#!/usr/bin/env node
// web-sourced props (Nov 21, CREDITS.md "Web-sourced props"): before / after shots in the interiors preview.
// "after" first (?libtrace=1 lists where each model went), then the same cameras with ?libswap=0 (the code-built props).
//   node tools/v2/library/websource-shots.mjs [--only bar,liquor]
import fs from 'node:fs';
import { withBrowser } from '../browser.mjs';
const a = process.argv.slice(2);
const ONLY = a.includes('--only')
  ? a[a.indexOf('--only') + 1].split(',')
  : null;
const D = 'docs/v2/shots/websource_nov21';
fs.mkdirSync(D, { recursive: true });
// store type (+ preview query) -> [model, shot name, front distance, camera height, look height, side offset]
const PLAN = {
  'bar&n=1&v=1': [['beer_tap', 'beer_taps', 1.15, 0.5, 0.18, 0.45]],
  'liquor&n=1': [['office_desk_small', 'office_desk', 0.95, 1.95, 0.45, 0.25]],
  'gas-convenience&n=1': [
    ['office_desk_small', 'office_desk_gas', 0.95, 1.95, 0.45, 0.25],
  ],
};
const shot = new Map();
await withBrowser({ width: 1280, height: 800, maxSeconds: 900 }, async (b) => {
  for (const mode of ['after', 'before']) {
    for (const type of Object.keys(PLAN)) {
      if (ONLY && !ONLY.includes(type.split('&')[0])) continue;
      const q = mode === 'after' ? '&libtrace=1' : '&libswap=0';
      await b.goto(
        `http://127.0.0.1:5200/src/world/interiors/preview.html?type=${type}&hud=0&post=1${q}`,
      );
      try {
        await b.waitFor('window.ready === true', 150);
      } catch (e) {
        console.log('not ready', type, mode);
      }
      await b.sleep(2500);
      if (mode === 'after') {
        const L = JSON.parse(
          (await b.eval('JSON.stringify(globalThis.__libPlaced || [])')) ||
            '[]',
        );
        console.log(type, 'placed', L.map((o) => o.n).join(' '));
        for (const [n, name, fd, ch, lh, side] of PLAN[type]) {
          const os = L.filter((q) => q.n === n);
          if (!os.length) {
            console.log('  missing', n);
            continue;
          }
          const o = os[Math.floor(os.length / 2)];
          const [x, y, z] = o.p,
            fx = Math.sin(o.yaw),
            fz = Math.cos(o.yaw),
            rx = Math.cos(o.yaw),
            rz = -Math.sin(o.yaw);
          const cam = [
              x + fx * fd + rx * side,
              y + ch,
              z + fz * fd + rz * side,
            ],
            look = [x, y + lh, z];
          shot.set(type + ':' + name, { cam, look });
        }
      }
      for (const [, name] of PLAN[type]) {
        const S = shot.get(type + ':' + name);
        if (!S) continue;
        await b.eval(
          `(() => { const c = window.camera; c.position.set(${S.cam}); c.lookAt(${S.look}); c.fov = 55; c.updateProjectionMatrix(); return 1; })()`,
        );
        await b.sleep(700);
        await b.screenshot(`${D}/${name}_${mode}.jpg`);
        console.log('shot', name, mode);
      }
    }
  }
  const errs = [...new Set(b.errors)];
  console.log('CONSOLE ERRORS', errs.length, errs.slice(0, 8).join('\n'));
});
