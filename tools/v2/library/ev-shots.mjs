#!/usr/bin/env node
// Nov 21 inbox: the EV charging post at a gas station (src/vehicles/ownership/stations.js), after / before (?libswap=0).
//   node tools/v2/library/ev-shots.mjs after|before
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const MODE = process.argv[2] === 'before' ? 'before' : 'after';
const D = 'docs/v2/shots/inbox_nov21',
  CAMS = `${D}/ev_cams.json`;
await withBrowser({ width: 1280, height: 800, maxSeconds: 900 }, async (b) => {
  await b.goto(
    'http://127.0.0.1:5200/?mute=1' + (MODE === 'before' ? '&libswap=0' : ''),
  );
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 480);
  await startGame(b);
  await b.eval(
    `(() => { game.timeExternal = true; game.timeOfDay = 12; return 1; })()`,
  );
  await b.sleep(6000);
  // the station nearest downtown with chargers
  const st = JSON.parse(
    await b.eval(
      `(() => { const L = (game.ownership?.stations?.all?.() || []).filter((s) => s.chargers?.length); L.sort((a, b) => Math.hypot(a.x - 300, a.z) - Math.hypot(b.x - 300, b.z)); const s = L[0]; return JSON.stringify(s ? { x: s.x, z: s.z, c: s.chargers[0], n: L.length } : null); })()`,
    ),
  );
  console.log('station', JSON.stringify(st));
  if (!st) return;
  await b.eval(`game.teleport(${st.c.x + 6}, undefined, ${st.c.z + 6}, 0)`);
  await b.sleep(16000);
  let C = fs.existsSync(CAMS)
    ? JSON.parse(fs.readFileSync(CAMS, 'utf8'))
    : null;
  if (MODE === 'after' || !C) {
    const y = Number(
      await b.eval(`game.city?.groundHeightAt?.(${st.c.x}, ${st.c.z}) || 0`),
    );
    const ry = st.c.ry || 0,
      fx = Math.sin(ry),
      fz = Math.cos(ry);
    C = {
      cam: [
        st.c.x + fx * 3.2 + fz * 1.4,
        y + 1.6,
        st.c.z + fz * 3.2 - fx * 1.4,
      ],
      look: [st.c.x, y + 1.0, st.c.z],
    };
    fs.writeFileSync(CAMS, JSON.stringify(C));
  }
  await b.eval(
    `(() => { game.cameraOverride = (dt, cam) => { cam.position.set(${C.cam}); cam.lookAt(${C.look}); if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); } return true; }; return 1; })()`,
  );
  await b.sleep(2500);
  await b.screenshot(`${D}/ev_station_${MODE}.jpg`);
  console.log(
    'CONSOLE ERRORS',
    [...new Set(b.errors)].length,
    [...new Set(b.errors)].slice(0, 5).join('\n'),
  );
});
