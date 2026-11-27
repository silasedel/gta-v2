#!/usr/bin/env node
// QA Nov 22: is an autosave there after a reload? Free roam, force an autosave, reload the menu page and ask the save
// system (list, latestAutosave) and the menu (Continue enabled) at 2 s, 10 s and 25 s.
//   perl -e 'alarm shift; exec @ARGV' 600 node tools/v2/story/continue_probe.mjs
import { withBrowser, GAME_READY } from '../browser.mjs';

const URL = 'http://127.0.0.1:5200/?mute=1&menu=1';
await withBrowser({ width: 1280, height: 720, maxSeconds: 580 }, async (b) => {
  await b.goto(URL);
  await b.waitFor(GAME_READY + ' && !!game.frontEnd?.quick', 480);
  await b.sleep(1500);
  await b.eval(`game.frontEnd.quick.openMenu()`);
  await b.sleep(1500);
  await b.eval(`game.frontEnd.quick.choose('freeroam')`);
  await b.waitFor('!game.ui.title && !game.frontEnd.active', 240);
  await b.sleep(6000);
  const saved = await b.eval(`(async () => {
    const r = await game.save.save({ kind: 'auto', reason: 'probe' });
    const l = await game.save.list();
    return JSON.stringify({ r, slot: game.save.slot, list: l.map((s) => [s.slot, Object.keys(s.records || {})]) });
  })()`);
  console.log('saved', saved);
  await b.goto(URL);
  await b.waitFor(GAME_READY + ' && !!game.frontEnd?.quick', 480);
  for (const t of [2, 8, 15]) {
    await b.sleep(t * 1000);
    const s = await b.eval(`(async () => {
      const l = await game.save.list();
      const best = await game.story.latestAutosave?.();
      game.frontEnd.quick.openMenu();
      await new Promise((r) => setTimeout(r, 1200));
      const c = document.querySelector('.pm-item[data-id="continue"]');
      return JSON.stringify({ list: l.map((s) => [s.slot, Object.keys(s.records || {})]), best: !!best,
        loaded: game.save.loaded, cont: c ? !c.disabled : null });
    })()`);
    console.log('after reload', t, s);
  }
  console.log('errors', b.errors.slice(0, 5));
});
