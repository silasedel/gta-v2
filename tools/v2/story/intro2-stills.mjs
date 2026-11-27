#!/usr/bin/env node
// Intro v2 prison: quick still frames for look development (one short browser run, no full mission play-through).
//   node tools/v2/story/intro2-stills.mjs [--sets cell,corridor,office] [--out <dir>] [--w 1280 --h 720] [--tag r2]
// cell: starts intro2.prisonCell and films fixed shots in the cell; corridor: intro2.prisonWalk, shots down the corridor;
// office: intro2.counselor1 with the cutscene slowed, one still per shot. Writes <out>/<tag>_<set>_<n>.png.
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (!a[i].startsWith('--')) continue;
  const k = a[i].slice(2);
  o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
}
const OUT = o.out || 'docs/v2/shots/intro2';
const TAG = o.tag || 'still';
const SETS = (o.sets || 'cell,corridor,office').split(',');
fs.mkdirSync(OUT, { recursive: true });
const S = { x: -7050, y: 300, z: 1500 };
const W = (x, y, z) => ({ x: S.x + x, y: S.y + y, z: S.z + z });

// fixed camera stills in the set frame: [name, pos, look, mm, focus]
const STILLS = {
  cell: [
    [
      'ots_dolores',
      [2.78, 1.62, 2.95],
      [1.0, 1.25, 4.7],
      30,
      [0.98, 1.12, 4.12],
    ],
    ['dolores', [1.85, 1.4, 3.72], [0.98, 1.12, 4.12], 55, [0.98, 1.12, 4.12]],
    ['window_shaft', [2.7, 1.1, 2.0], [1.4, 1.4, 5.4], 24, [1.6, 1.0, 4.0]],
    ['mari', [1.02, 1.32, 4.62], [2.1, 1.55, 3.6], 45, [2.1, 1.55, 3.6]],
  ],
  corridor: [
    ['long', [2.4, 1.65, 0.2], [29, 1.3, 0.5], 32, [10, 1.4, 0]],
    ['doors', [12, 1.4, -1.0], [22, 1.4, 1.2], 35, [16, 1.4, 1.4]],
    ['dayroom', [8.8, 1.6, -0.6], [5, 1.0, -4.2], 30, [5, 1, -4]],
  ],
};

await withBrowser(
  { width: +(o.w || 1280), height: +(o.h || 720), maxSeconds: +(o.max || 900) },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute');
    await b.waitFor(GAME_READY, 480);
    await startGame(b);
    await b.eval('game.story.quitMission(); true');
    const still = async (set, name, pos, look, mm, focus) => {
      const def = {
        id: 'still',
        skippable: false,
        fadeIn: false,
        fadeOut: false,
        shots: [
          {
            dur: 30,
            mm,
            from: { pos: W(...pos), look: W(...look) },
            focus: W(...focus),
            handheld: 0,
          },
        ],
      };
      await b.eval(
        `(window.__still = game.story.playCutscene(${JSON.stringify(def)}), true)`,
      );
      await b.sleep(4500);
      const f = path.join(OUT, `${TAG}_${set}_${name}.png`);
      await b.screenshot(f);
      console.log('[stills]', f);
      await b.eval(
        'game.story.cutscenes.active && (game.story.cutscenes.active.skipped = true); true',
      );
      await b.waitFor('!game.story.cutscenes.active', 30);
    };
    const start = async (id, ready) => {
      await b.eval(
        `game.story.startMission(${JSON.stringify(id)}).then(() => true)`,
      );
      if (ready) await b.waitFor(ready, 120);
      await b.sleep(2000);
    };
    if (SETS.includes('cell')) {
      await start(
        'intro2.prisonCell',
        'game.story.active && game.story.active.ctx.h.cellmate',
      );
      await b.screenshot(path.join(OUT, `${TAG}_cell_play.png`));
      for (const s of STILLS.cell) await still('cell', ...s);
      await b.eval('game.story.quitMission(); true');
    }
    if (SETS.includes('corridor')) {
      await start(
        'intro2.prisonWalk',
        'game.story.active && game.story.active.ctx.h.guard',
      );
      await b.sleep(2500);
      await b.screenshot(path.join(OUT, `${TAG}_corridor_play.png`));
      for (const s of STILLS.corridor) await still('corridor', ...s);
      await b.eval('game.story.quitMission(); true');
    }
    if (SETS.includes('office')) {
      await b.eval('game.cutsceneSlow = 10; true');
      await start('intro2.counselor1', 'game.story.cutscenes.active');
      for (const k of [0, 1, 2, 5]) {
        await b.waitFor(
          `(game.story.cutscenes.active?.shot ?? -1) >= ${k}`,
          240,
        );
        await b.sleep(k === 0 ? 9000 : 6000);
        const f = path.join(OUT, `${TAG}_office_${k}.png`);
        await b.screenshot(f);
        console.log('[stills]', f);
      }
      await b.eval('game.story.quitMission(); game.cutsceneSlow = 1; true');
    }
    const errs = [...new Set(b.errors)].slice(0, 20);
    console.log('[stills] errors', errs.length, errs.join('\n').slice(0, 2000));
  },
);
