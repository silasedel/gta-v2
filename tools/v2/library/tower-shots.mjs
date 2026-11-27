#!/usr/bin/env node
// Nov 21 inbox: the observation tower at its bend on the spring run (src/world/everglades/tower.js), shot from the
// water and from the bank, after / before (?libswap=0).   node tools/v2/library/tower-shots.mjs after|before
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const MODE = process.argv[2] === 'before' ? 'before' : 'after';
const D = 'docs/v2/shots/inbox_nov21',
  CAMS = `${D}/tower_cams.json`;
await withBrowser({ width: 1280, height: 800, maxSeconds: 1200 }, async (b) => {
  await b.goto(
    'http://127.0.0.1:5200/?mute=1' + (MODE === 'before' ? '&libswap=0' : ''),
  );
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 480);
  await startGame(b);
  await b.eval(
    `(() => { game.timeExternal = true; game.timeOfDay = 16; game.weather?.set?.('clear', { instant: true }); game.teleport(-1590, undefined, -770, 0); return 1; })()`,
  );
  await b.sleep(30000);
  let C = fs.existsSync(CAMS)
    ? JSON.parse(fs.readFileSync(CAMS, 'utf8'))
    : null;
  if (MODE === 'after') {
    const r = await b.eval(
      `(() => { const t = game.everglades?.parts?.tower; const s = t?.spot; return s && s.found !== false ? JSON.stringify({ x: s.x, z: s.z, h: s.heading, y: game.everglades.parts.tower.stats?.at ? 0 : 0, top: s.top }) : ''; })()`,
    );
    console.log('tower spot', r);
    if (r) {
      let { x, z, h, top } = JSON.parse(r);
      // the tower builds when the player is near: go to the bank behind it and wait for it
      await b.eval(
        `game.teleport(${x - Math.sin(h) * 14}, undefined, ${z - Math.cos(h) * 14}, ${h})`,
      );
      for (let k = 0; k < 12 && !top; k++) {
        await b.sleep(5000);
        top = Number(
          await b.eval(`game.everglades?.parts?.tower?.spot?.top || 0`),
        );
      }
      console.log('tower top', top);
      const y = top ? top - 14.4 : 0;
      // the tower faces the water along its heading: one shot from out on the water, one from the bank behind it
      const fx = Math.sin(h),
        fz = Math.cos(h);
      C = [
        {
          cam: [x + fx * 60 - fz * 14, y + 2.5, z + fz * 60 + fx * 14],
          look: [x, y + 9, z],
        },
        {
          cam: [x - fx * 9 + fz * 4, y + 1.7, z - fz * 9 - fx * 4],
          look: [x, y + 3, z],
        },
      ];
      fs.writeFileSync(CAMS, JSON.stringify(C));
    }
  }
  if (!C) return console.log('no camera');
  if (MODE === 'before') {
    await b.eval(`game.teleport(${C[1].cam[0]}, undefined, ${C[1].cam[2]}, 0)`);
    await b.sleep(25000);
  }
  for (const [i, c] of C.entries()) {
    await b.eval(
      `(() => { game.cameraOverride = (dt, cam) => { cam.position.set(${c.cam}); cam.lookAt(${c.look}); if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); } return true; }; return 1; })()`,
    );
    await b.sleep(3000);
    await b.screenshot(`${D}/tower_${i ? 'feet' : 'water'}_${MODE}.jpg`);
  }
  console.log(
    'CONSOLE ERRORS',
    [...new Set(b.errors)].length,
    [...new Set(b.errors)].slice(0, 5).join('\n'),
  );
});
