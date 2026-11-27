#!/usr/bin/env node
// Intro v2: Play from the menu goes straight from black into the opening cutscene (no free-roam pan-in at the house),
// and the intro parts follow each other with no Mission Passed card. One short session (< 10 min):
//   menu (?menu=1) -> Enter on Play -> the opening cutscene (skipped after a few seconds) -> intro2.prisonCell starts.
// Records the cinema owners / shots seen, the black overlay, Mission Passed cards played, the gap between the
// opening's pass and the next part's start, and stills.
//   perl -e 'alarm shift; exec @ARGV' 900 node tools/v2/story/intro2_menu_play.mjs [--out docs/v2/shots/intro2/menu]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY } from '../browser.mjs';

const a = process.argv.slice(2);
const OUT = a.includes('--out')
  ? a[a.indexOf('--out') + 1]
  : 'docs/v2/shots/intro2/menu';
fs.mkdirSync(OUT, { recursive: true });
const log = (...m) => console.log('[menu]', ...m);
const report = { events: [], samples: [], passedCards: 0, errors: [] };

await withBrowser({ width: 1280, height: 720, maxSeconds: 600 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1&menu=1');
  await b.waitFor(GAME_READY, 480);
  await b.sleep(4000);
  // watch: events, Mission Passed cards, and every frame's cinema owner + black overlay
  await b.eval(`(() => {
    const W = (window.__mp = { ev: [], owners: [], passed: 0 });
    for (const e of ['mission:start', 'mission:pass', 'cutscene:start', 'cutscene:end'])
      game.on(e, (d) => W.ev.push({ e, id: d && d.id, t: Math.round(performance.now()) }));
    const p = game.passed;
    if (p && p.play) {
      const orig = p.play.bind(p);
      p.play = (...x) => { W.passed++; return orig(...x); };
    }
    let last = '';
    const tick = () => {
      const c = game.cinema;
      const el = document.querySelector('.pm-cine-black');
      const k = (c && c.active ? (c._owner || '?') : '-') + '|' + (el ? Number(getComputedStyle(el).opacity).toFixed(1) : 'x');
      if (k !== last) { last = k; W.owners.push({ k, t: Math.round(performance.now()) }); }
      requestAnimationFrame(tick);
    };
    tick();
    return true;
  })()`);
  // the title, then the main menu: Enter until the menu's Play is chosen (the first item)
  for (let i = 0; i < 40; i++) {
    const st = await b.eval(
      'JSON.stringify({ title: !!(game.ui && game.ui.title), story: !!game.story.active })',
    );
    const s = JSON.parse(st);
    if (s.story) break;
    await b.key('Enter', true, 'Enter');
    await b.key('Enter', false, 'Enter');
    await b.sleep(1500);
  }
  log('a mission is running');
  for (let i = 0; i < 6; i++) {
    await b.sleep(2500);
    await b.screenshot(path.join(OUT, `play_${i}.png`));
  }
  // skip the opening cutscene (hold Enter 1.3 s) and wait for the next part
  await b.waitFor('game.story.cutscenes.active', 120);
  await b.sleep(3000);
  await b.key('Enter', true, 'Enter');
  await b.sleep(1400);
  await b.key('Enter', false, 'Enter');
  await b.waitFor(
    "window.__mp.ev.some((e) => e.e === 'mission:start' && e.id === 'intro2.prisonCell')",
    120,
  );
  await b.sleep(6000);
  await b.screenshot(path.join(OUT, 'cell_start.png'));
  const W = JSON.parse(await b.eval('JSON.stringify(window.__mp)'));
  report.events = W.ev;
  report.owners = W.owners;
  report.passedCards = W.passed;
  const pass = W.ev.find(
    (e) => e.e === 'mission:pass' && e.id === 'intro2.opening',
  );
  const next = W.ev.find(
    (e) => e.e === 'mission:start' && e.id === 'intro2.prisonCell',
  );
  report.passToNextMs = pass && next ? next.t - pass.t : null;
  // a pan-in would show the 'intro' cinema owner (the frontend's reveal crane) with the black overlay clear
  report.panIn = W.owners.some((o) => o.k.startsWith('intro|0'));
  report.errors = [...new Set(b.errors)].slice(0, 20);
});

fs.writeFileSync(
  path.join(OUT, 'report.json'),
  JSON.stringify(report, null, 1),
);
log(
  'pan-in',
  report.panIn,
  'passed cards',
  report.passedCards,
  'pass -> next ms',
  report.passToNextMs,
  'errors',
  report.errors.length,
);
