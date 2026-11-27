#!/usr/bin/env node
// Showcase launcher (Nov 24): title menu -> Showcase -> one row -> the part starts, and nothing is saved.
//   node tools/v2/showcase/launcher_test.mjs --port 5205 --keys yacht,race,jet,casino,intro [--out <dir>]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY } from '../browser.mjs';

const a = process.argv.slice(2);
const arg = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
const PORT = arg('--port', '5205');
const KEYS = arg('--keys', 'intro,yacht,race,jet,casino').split(',');
// per part: the watchdog (s); a loaded machine needs more than the default
const MAX = Number(arg('--max', '420'));
const OUT = arg('--out', 'docs/v2/shots/showcase_nov24/launcher');
fs.mkdirSync(OUT, { recursive: true });
const report = {};

for (const key of KEYS) {
  await withBrowser(
    { width: 1280, height: 720, maxSeconds: MAX },
    async (b) => {
      await b.goto(`http://localhost:${PORT}/?mute=1&menu=1`);
      await b.waitFor(GAME_READY, 400);
      await b.sleep(3000);
      // Enter through the title until the menu's Showcase row is on screen
      for (let i = 0; i < 20; i++) {
        const on = await b.eval(
          `!!document.querySelector('.pm-item[data-id="showcase"]')`,
        );
        if (on) break;
        await b.key('Enter', true, 'Enter');
        await b.key('Enter', false, 'Enter');
        await b.sleep(1200);
      }
      await b.eval(
        `document.querySelector('.pm-item[data-id="showcase"]').click()`,
      );
      await b.sleep(1200);
      if (key === KEYS[0]) await b.screenshot(path.join(OUT, 'menu.png'));
      await b.eval(`document.querySelector('[data-show="${key}"]').click()`);
      const t0 = Date.now();
      // the part has started: a mission is running, or (yacht) the player has control near the pier
      await b.waitFor(
        key === 'yacht'
          ? '!game.ui.title && !game.frontEnd?.active && !game.storyLoading && game.yachtParty && game.yachtParty.status != null'
          : '!!game.story.active',
        300,
      );
      // then wait for the picture: the black over the mission load lifts (headless loads are slow)
      let black = 1;
      for (let i = 0; i < 60 && black > 0.1; i++) {
        await b.sleep(2000);
        black = Number(
          await b.eval(
            `(() => { const e = document.querySelector('.pm-cine-black'); return e ? Number(getComputedStyle(e).opacity) : 0; })()`,
          ),
        );
      }
      await b.sleep(4000);
      await b.screenshot(path.join(OUT, `${key}.png`));
      await b.sleep(15000);
      await b.screenshot(path.join(OUT, `${key}_b.png`));
      const st = JSON.parse(
        await b.eval(`JSON.stringify({
        mission: game.story.active?.def?.id || game.story.active?.id || null,
        saveEnabled: game.save.enabled,
        pos: [Math.round(game.player.position.x), Math.round(game.player.position.z)],
        yacht: game.yachtParty ? game.yachtParty.status : null,
        cash: game.wallet?.cash,
        hour: game.timeOfDay,
        black: (() => { const e = document.querySelector('.pm-cine-black'); return e ? Number(getComputedStyle(e).opacity) : null; })(),
        step: game.story.active?.index ?? null,
        chase: game.story.active?.ctx?.data?.chase?.state ?? null,
      })`),
      );
      st.secs = Math.round((Date.now() - t0) / 1000);
      st.errors = b.errors.slice(0, 8);
      report[key] = st;
      console.log(key, JSON.stringify(st));
    },
  );
}
fs.writeFileSync(
  path.join(OUT, 'report.json'),
  JSON.stringify(report, null, 2),
);
