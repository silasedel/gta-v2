#!/usr/bin/env node
// Nov 22: the hotel / office lobby elevator built from the user's Models/Elevators (fixtures/elevator.js), before / after,
// in the interiors preview (no game boot). "after" first (?libtrace=1 lists where the elevator went), then ?libswap=0.
//   node tools/v2/library/elevator-shots.mjs [port] [variant]
import fs from 'node:fs';
import { withBrowser } from '../browser.mjs';
const PORT = process.argv[2] || '5200';
const VAR = process.argv[3] || '0';
const EXTRA = process.argv[4] || ''; // e.g. '&w=5.4&d=8' (a narrow lobby: frame and panel only)
const TAG = EXTRA ? '_narrow' : '';
const D = 'docs/v2/shots/elevator_nov22';
fs.mkdirSync(D, { recursive: true });
let E = null;
await withBrowser({ width: 1280, height: 800, maxSeconds: 280 }, async (b) => {
  for (const mode of ['after', 'before']) {
    const q = mode === 'after' ? '&libtrace=1' : '&libswap=0';
    await b.goto(
      `http://127.0.0.1:${PORT}/src/world/interiors/preview.html?type=lobby&n=1&v=${VAR}&hud=0&post=1${q}${EXTRA}`,
    );
    try {
      await b.waitFor('window.ready === true', 150);
    } catch (e) {
      console.log('not ready', mode);
    }
    await b.sleep(2500);
    if (mode === 'after') {
      const L = JSON.parse(
        (await b.eval(
          'JSON.stringify((globalThis.__elevPlaced || []).map((o) => ({ p: o.p, yaw: o.yaw })))',
        )) || '[]',
      );
      console.log('elevators', JSON.stringify(L));
      E = L[0] || null;
      // flat (narrow room): the elevator sits on the back wall near a side; aim at the libtrace'd frame instead
      if (!E) {
        const F = JSON.parse(
          (await b.eval(
            'JSON.stringify((globalThis.__libPlaced || []).filter((o) => /elevator/.test(o.n)))',
          )) || '[]',
        );
        console.log('flat', JSON.stringify(F));
        if (!F.length) break;
        E = { p: F[0].p, yaw: F[0].yaw };
      }
    }
    const [x, y, z] = E.p;
    const fx = Math.sin(E.yaw),
      fz = Math.cos(E.yaw);
    // front (far: doors closed), near (doors open, looking into the cab), inside the cab looking out
    const cams = [
      [
        'front',
        [x + fx * 5 - fz * 1.2, 1.6, z + fz * 5 + fx * 1.2],
        [x, 1.2, z],
      ],
      [
        'open',
        [x + fx * 1.9, 1.6, z + fz * 1.9],
        [x - fx * 1, 1.1, z - fz * 1],
      ],
      [
        'inside',
        [x - fx * 1.4, 1.55, z - fz * 1.4],
        [x + fx * 3, 1.2, z + fz * 3],
      ],
    ];
    for (const [name, cam, look] of mode === 'after'
      ? cams
      : cams.slice(0, 1)) {
      await b.eval(
        `(() => { const c = window.camera; c.position.set(${cam}); c.lookAt(${look}); c.fov = 60; c.updateProjectionMatrix(); return 1; })()`,
      );
      await b.sleep(name === 'front' ? 2600 : 1800);
      await b.screenshot(`${D}/lobby_v${VAR}${TAG}_${name}_${mode}.jpg`);
      console.log('shot', name, mode);
    }
  }
  const errs = [...new Set(b.errors)];
  console.log('CONSOLE ERRORS', errs.length, errs.slice(0, 8).join('\n'));
});
