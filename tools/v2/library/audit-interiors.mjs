#!/usr/bin/env node
// Nov 22 audit: before / after shots of interior fixtures swapped for the user's library models, in the interiors
// preview (no game boot). "after" first (?libtrace=1 lists where each model went), then the same cameras with ?libswap=0
// (the code-built fallbacks).   PORT=5247 node tools/v2/library/audit-interiors.mjs [--only payday]
import fs from 'node:fs';
import { withBrowser } from '../browser.mjs';
const a = process.argv.slice(2);
const ONLY = a.includes('--only')
  ? a[a.indexOf('--only') + 1].split(',')
  : null;
const D = 'docs/v2/shots/audit_nov22';
const PORT = process.env.PORT || '5200';
fs.mkdirSync(D, { recursive: true });
// store type -> [model, shot name, front distance, camera height, look height, side offset]
const PLAN = {
  payday: [
    ['money_stack_20', 'payday_cash', 0.9, 1.4, 0.9, 0.3],
    ['old_safe', 'payday_safe', 1.6, 1.4, 0.5, 0.5],
    ['office_chair', 'payday_chair', -1.3, 1.9, 0.5, 0.4],
  ],
  'gas-convenience': [
    ['office_chair', 'gas_chair', -1.3, 1.9, 0.5, 0.4],
  ],
};
const shot = new Map();
await withBrowser({ width: 1280, height: 800, maxSeconds: 280 }, async (b) => {
  for (const mode of ['after', 'before']) {
    for (const type of Object.keys(PLAN)) {
      if (ONLY && !ONLY.includes(type)) continue;
      const q = mode === 'after' ? '&libtrace=1' : '&libswap=0';
      await b.goto(
        `http://127.0.0.1:${PORT}/src/world/interiors/preview.html?type=${type}&n=1&hud=0&post=1${q}`,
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
