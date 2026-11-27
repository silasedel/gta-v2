#!/usr/bin/env node
// Nov 21 inbox: the prison counselor's office (story/sets/prisonOffice.js) props, before / after. Builds the prison
// set, finds the filing cabinets (their 0.48 / 0.569 stretch) and shoots them from the room.
//   node tools/v2/library/office-shots.mjs after|before
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const MODE = process.argv[2] === 'before' ? 'before' : 'after';
const D = 'docs/v2/shots/inbox_nov21',
  CAMS = `${D}/office_cams.json`;
await withBrowser({ width: 1280, height: 800, maxSeconds: 600 }, async (b) => {
  await b.goto(
    'http://127.0.0.1:5200/?mute=1' + (MODE === 'before' ? '&libswap=0' : ''),
  );
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 480);
  await startGame(b);
  console.log(
    await b.eval(
      `(async () => { const m = await import('/src/story/sets/prison.js'); window.__set = await m.acquirePrisonSet(game, 'full'); const r = window.__set.root; const p = r.localToWorld(new r.position.constructor(31.0, 0.1, 0.5)); game.teleport(p.x, p.y, p.z, Math.PI); return 'ok'; })()`,
    ),
  );
  await b.sleep(9000);
  let C = fs.existsSync(CAMS)
    ? JSON.parse(fs.readFileSync(CAMS, 'utf8'))
    : null;
  if (MODE === 'after') {
    const r = await b.eval(
      `(() => { const out = []; game.scene.traverse((o) => { if (Math.abs(o.scale.x - 0.48 / 0.569) < 1e-3) { o.updateMatrixWorld(true); const p = o.getWorldPosition(o.position.clone()); out.push(p.toArray()); } }); return JSON.stringify(out); })()`,
    );
    const L = JSON.parse(r);
    console.log('cabinets', r);
    if (L.length) {
      const [a, c] = [L[0], L[L.length - 1]];
      const mx = (a[0] + c[0]) / 2,
        my = a[1],
        mz = (a[2] + c[2]) / 2;
      // the cabinets face the room (+Z of the set); stand 2.2 m out, a little to the side
      const r2 = await b.eval(
        `(() => { const r = window.__set.root; r.updateMatrixWorld(true); const V = r.position.constructor; const f = new V(0, 0, 1).transformDirection(r.matrixWorld); return JSON.stringify(f.toArray()); })()`,
      );
      const f = JSON.parse(r2);
      C = {
        cam: [
          mx + f[0] * 2.2 + f[2] * 0.6,
          my + 1.5,
          mz + f[2] * 2.2 - f[0] * 0.6,
        ],
        look: [mx, my + 0.7, mz],
      };
      fs.writeFileSync(CAMS, JSON.stringify(C));
    }
  }
  if (C) {
    await b.eval(
      `(() => { game.cameraOverride = (dt, cam) => { cam.position.set(${C.cam}); cam.lookAt(${C.look}); if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); } return true; }; return 1; })()`,
    );
    await b.sleep(2500);
    await b.screenshot(`${D}/filing_office_${MODE}.jpg`);
    // the desk phone: from behind Mari's chair side, looking across the desk at the counselor's corner
    const ph = await b.eval(
      `(() => { const r = window.__set.root; r.updateMatrixWorld(true); let p = null; game.scene.traverse((o) => { if (!p && o.isMesh && /phone/i.test(o.material?.map?.name || o.material?.name || '')) p = o.getWorldPosition(o.position.clone()); }); return p ? JSON.stringify(p.toArray()) : ''; })()`,
    );
    const P = ph ? JSON.parse(ph) : null;
    const CP = fs.existsSync(`${D}/office_phone_cam.json`)
      ? JSON.parse(fs.readFileSync(`${D}/office_phone_cam.json`, 'utf8'))
      : null;
    let Q = CP;
    if (MODE === 'after' && P) {
      const f = JSON.parse(
        await b.eval(
          `(() => { const r = window.__set.root; const V = r.position.constructor; return JSON.stringify(new V(1, 0, 0).transformDirection(r.matrixWorld).toArray()); })()`,
        ),
      );
      Q = {
        cam: [
          P[0] + f[0] * 0.9 + f[2] * 0.5,
          P[1] + 0.55,
          P[2] + f[2] * 0.9 - f[0] * 0.5,
        ],
        look: P,
      };
      fs.writeFileSync(`${D}/office_phone_cam.json`, JSON.stringify(Q));
    }
    if (Q) {
      await b.eval(
        `(() => { game.cameraOverride = (dt, cam) => { cam.position.set(${Q.cam}); cam.lookAt(${Q.look}); return true; }; return 1; })()`,
      );
      await b.sleep(2000);
      await b.screenshot(`${D}/phone_office_${MODE}.jpg`);
    }
    console.log('shot', MODE);
  }
  console.log(
    'CONSOLE ERRORS',
    [...new Set(b.errors)].length,
    [...new Set(b.errors)].slice(0, 5).join('\n'),
  );
});
