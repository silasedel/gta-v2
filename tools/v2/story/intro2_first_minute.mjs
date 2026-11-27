#!/usr/bin/env node
// QA (Nov 22): the first minute of a New Game the way the user sees it, nothing skipped.
// menu (?menu=1) -> Enter on Play -> one still every --every seconds for --secs seconds, with the subtitle, the
// mission / step, the cinema owner and the player's state logged per still; console errors at the end.
//   SL_PORT=5237 perl -e 'alarm shift; exec @ARGV' 300 node tools/v2/story/intro2_first_minute.mjs [--out dir] [--secs 75] [--every 3]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (!a[i].startsWith('--')) continue;
  const k = a[i].slice(2);
  o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
}
const OUT = o.out || 'docs/v2/shots/qa_nov22/intro';
const SECS = +(o.secs || 75);
const EVERY = +(o.every || 3);
const Q = o.q || '';
fs.mkdirSync(OUT, { recursive: true });
const log = (...m) => console.log('[first]', ...m);
const rows = [];

await withBrowser(
  { width: 1280, height: 720, maxSeconds: SECS + 200 },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1&menu=1' + Q);
    await b.waitFor(GAME_READY, 480);
    await b.sleep(2500);
    await b.screenshot(path.join(OUT, 'fm_title.png'));
    for (let i = 0; i < 40; i++) {
      if (await b.eval('!!game.story.active')) break;
      await b.key('Enter', true, 'Enter');
      await b.key('Enter', false, 'Enter');
      await b.sleep(1200);
      if (i === 1) await b.screenshot(path.join(OUT, 'fm_menu.png'));
    }
    // --probe a,b: every browser frame while the cutscene clock is between a and b s: the clock, the camera x, the
    // black overlay and the place card (did a cut show the wrong picture under a lifting black?)
    if (o.probe) {
      const [pa, pb] = String(o.probe).split(',').map(Number);
      await b.eval(`(() => {
        const P = (window.__probe = []);
        const f = () => {
          const cs = game.story.cutscenes && game.story.cutscenes.active;
          if (cs && cs.t >= ${pa} && cs.t <= ${pb}) {
            const el = document.querySelector('.pm-cine-black');
            const card = document.querySelector('.i2-card');
            P.push([
              Math.round(performance.now()),
              Math.round(cs.t * 100) / 100,
              Math.round(game.camera.position.x),
              el ? Number(getComputedStyle(el).opacity).toFixed(2) : 'x',
              card ? Number(getComputedStyle(card).opacity).toFixed(2) : '-',
            ]);
          }
          requestAnimationFrame(f);
        };
        f();
        return true;
      })()`);
    }
    const t0 = Date.now();
    let n = 0;
    while ((Date.now() - t0) / 1000 < SECS) {
      const name = `fm_${String(n).padStart(2, '0')}.png`;
      await b.screenshot(path.join(OUT, name));
      const info = await b.eval(`JSON.stringify((() => {
        const s = game.story;
        const sub = document.querySelector('.st-sub.on');
        const c = game.cinema;
        const p = game.player && game.player.position;
        const cam = game.camera && game.camera.position;
        return {
          m: s.active && (s.active.id || s.active.def && s.active.def.id),
          step: s.active && s.active.stepId,
          cut: !!(s.cutscenes && s.cutscenes.active),
          shot: s.cutscenes && s.cutscenes.active && s.cutscenes.active.shotIndex,
          owner: c && c.active ? c._owner : null,
          sub: sub ? sub.textContent : '',
          p: p && [p.x, p.y, p.z].map((v) => Math.round(v * 10) / 10),
          cam: cam && [cam.x, cam.y, cam.z].map((v) => Math.round(v * 10) / 10),
        };
      })())`);
      const r = {
        t: Math.round((Date.now() - t0) / 100) / 10,
        name,
        ...JSON.parse(info),
      };
      rows.push(r);
      log(JSON.stringify(r));
      n++;
      await b.sleep(EVERY * 1000);
    }
    if (o.probe)
      rows.push({
        probe: JSON.parse(await b.eval('JSON.stringify(window.__probe)')),
      });
    rows.push({ errors: [...new Set(b.errors)].slice(0, 30) });
  },
);
fs.writeFileSync(
  path.join(OUT, 'first_minute.json'),
  JSON.stringify(rows, null, 1),
);
log('errors', JSON.stringify(rows[rows.length - 1].errors));
