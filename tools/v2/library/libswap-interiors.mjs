#!/usr/bin/env node
// libswap (Nov 21): before / after shots of the interior fixtures that became the user's library models, in the interiors
// preview (no game boot). "after" first (?libtrace=1 lists where each model went), then the same cameras with ?libswap=0
// (the code-built fallbacks).   node tools/v2/library/libswap-interiors.mjs [--only grocery,cafe]
import fs from 'node:fs';
import { withBrowser } from '../browser.mjs';
const a = process.argv.slice(2);
const ONLY = a.includes('--only')
  ? a[a.indexOf('--only') + 1].split(',')
  : null;
const D = 'docs/v2/shots/libswap_nov21';
fs.mkdirSync(D, { recursive: true });
// store type -> [model, shot name, front distance, camera height, look height, side offset]
const PLAN = {
  'gas-convenience': [
    ['dome_camera', 'dome', 1.6, 1.7, 2.6, 0.9],
    ['bucket_5gal', 'mopbucket', 1.3, 1.2, 0.3, 0.5],
    ['metal_shelf', 'stockshelf', 2.3, 1.6, 1.0, 0.8],
    ['toilet', 'restroom', 1.5, 1.55, 0.6, 0.35],
  ],
  grocery: [['pallet', 'pallet', 1.7, 2.3, 0.3, 0.3]],
  cafe: [['pastry_top', 'pastrycase', 1.3, 1.55, 1.25, 0.5]],
  fastfood: [['diner_booth', 'booth', 2.4, 1.6, 0.6, 1.6]],
  lobby: [['reception_round', 'reception', 3.6, 1.8, 0.9, 1.2]],
};
const shot = new Map();
await withBrowser({ width: 1280, height: 800, maxSeconds: 900 }, async (b) => {
  for (const mode of ['after', 'before']) {
    for (const type of Object.keys(PLAN)) {
      if (ONLY && !ONLY.includes(type)) continue;
      const q = mode === 'after' ? '&libtrace=1' : '&libswap=0';
      await b.goto(
        `http://127.0.0.1:5200/src/world/interiors/preview.html?type=${type}&n=1&hud=0&post=1${q}`,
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
          const o = L.find((q) => q.n === n);
          if (!o) {
            console.log('  missing', n);
            continue;
          }
          // models placed turned 90 deg in their fixture frame (shelf, pallet, booth): the fixture's front is yaw - 90
          const yaw = /pallet|diner_booth/.test(n)
            ? o.yaw - Math.PI / 2
            : /metal_shelf/.test(n)
              ? o.yaw + Math.PI / 2
              : o.yaw;
          const [x, y, z] = o.p,
            fx = Math.sin(yaw),
            fz = Math.cos(yaw),
            rx = Math.cos(yaw),
            rz = -Math.sin(yaw);
          const cam = [x + fx * fd + rx * side, ch, z + fz * fd + rz * side],
            look = [x, n === 'dome_camera' ? y + 0.08 : lh, z];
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
  console.log(
    'tris',
    await b.eval('window.tris'),
    'calls',
    await b.eval('window.drawCalls'),
  );
  const errs = [...new Set(b.errors)];
  console.log('CONSOLE ERRORS', errs.length, errs.slice(0, 8).join('\n'));
});
