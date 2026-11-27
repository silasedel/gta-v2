#!/usr/bin/env node
// Nov 21 inbox: the police station flagpole (gameplay/police/civic.js) at the Little Havana station, after / before.
//   node tools/v2/library/flag-shots.mjs after|before
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const MODE = process.argv[2] === 'before' ? 'before' : 'after';
const D = 'docs/v2/shots/inbox_nov21',
  CAMS = `${D}/flag_cams.json`;
await withBrowser({ width: 1280, height: 800, maxSeconds: 900 }, async (b) => {
  await b.goto(
    'http://127.0.0.1:5200/?mute=1' + (MODE === 'before' ? '&libswap=0' : ''),
  );
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 480);
  await startGame(b);
  await b.eval(
    `(() => { game.timeExternal = true; game.timeOfDay = 11; game.weather?.set?.('clear', { instant: true }); game.teleport(-644, undefined, -120, 0); return 1; })()`,
  );
  await b.sleep(22000);
  let C = fs.existsSync(CAMS)
    ? JSON.parse(fs.readFileSync(CAMS, 'utf8'))
    : null;
  if (MODE === 'after') {
    const r = await b.eval(
      `(() => { const o = game.scene.getObjectByName('flagpole'); if (!o) return ''; const p = o.getWorldPosition(o.position.clone()); return JSON.stringify(p.toArray()); })()`,
    );
    console.log('flagpole', r);
    if (r) {
      const p = JSON.parse(r);
      C = {
        cam: [p[0] + 9, p[1] + 3.0, p[2] + 11],
        look: [p[0] + 1.2, p[1] + 8.5, p[2]],
      };
      fs.writeFileSync(CAMS, JSON.stringify(C));
    }
  }
  if (!C) return console.log('no camera');
  await b.eval(
    `(() => { game.cameraOverride = (dt, cam) => { cam.position.set(${C.cam}); cam.lookAt(${C.look}); if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); } return true; }; return 1; })()`,
  );
  await b.sleep(2500);
  await b.screenshot(`${D}/flag_station_${MODE}.jpg`);
  console.log(
    'CONSOLE ERRORS',
    [...new Set(b.errors)].length,
    [...new Set(b.errors)].slice(0, 5).join('\n'),
  );
});
