#!/usr/bin/env node
// Nov 22 audit: the counselor's desk in the prison office (story/sets/prisonOffice.js), before (?libswap=0) / after.
//   node tools/v2/library/prison-desk-shots.mjs [port] [after|before]   (one boot per mode)
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const PORT = process.argv[2] || '5200';
const D = 'docs/v2/shots/audit_nov22';
fs.mkdirSync(D, { recursive: true });
await withBrowser({ width: 1280, height: 720, maxSeconds: 290 }, async (b) => {
  for (const mode of [process.argv[3] || 'after']) {
    await b.goto(
      `http://127.0.0.1:${PORT}/?mute=1` +
        (mode === 'before' ? '&libswap=0' : ''),
    );
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      200,
    );
    await startGame(b);
    await b
      .eval(
        `(async () => {
      const m = await import('/src/story/sets/prison.js');
      const o = await import('/src/story/sets/prisonOffice.js');
      window.__set = await m.acquirePrisonSet(game, 'full');
      const r = window.__set.root;
      r.updateMatrixWorld(true);
      const P = m.PRISON.office;
      const V = r.position.constructor;
      const desk = r.localToWorld(new V(P.x + o.SPOTS.desk.x, 0.75, P.z + o.SPOTS.desk.z));
      const cam = r.localToWorld(new V(P.x + o.SPOTS.desk.x - 1.9, 1.55, P.z + o.SPOTS.desk.z + 0.9));
      game.teleport(cam.x, cam.y - 1.45, cam.z, Math.PI);
      const st = document.createElement('style');
      st.textContent = 'body > *:not(canvas) { visibility: hidden !important; }';
      document.head.appendChild(st);
      window.__cam = cam;
      window.__desk = desk;
      return JSON.stringify([cam.toArray(), desk.toArray()]);
    })()`,
      )
      .then((r) => console.log('cam, desk', r));
    await b.sleep(9000);
    await b.eval(
      `(() => { const cam = window.__cam, desk = window.__desk; game.cameraOverride = (dt, c) => { c.position.copy(cam); c.lookAt(desk.x, desk.y - 0.25, desk.z); if (c.fov !== 60) { c.fov = 60; c.updateProjectionMatrix(); } return true; }; return 1; })()`,
    );
    await b.sleep(2500);
    await b.screenshot(`${D}/prison_desk_${mode}.jpg`);
    console.log('shot', mode);
  }
  const errs = [...new Set(b.errors)];
  console.log('CONSOLE ERRORS', errs.length, errs.slice(0, 6).join('\n'));
});
process.exit(0);
