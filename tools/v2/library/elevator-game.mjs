#!/usr/bin/env node
// Nov 22: the lobby elevator in the full game (not the preview): walk up (doors open), stand in the cab, look out and around.
//   node tools/v2/library/elevator-game.mjs [port]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const PORT = process.argv[2] || '5200';
const D = 'docs/v2/shots/elevator_nov22';
fs.mkdirSync(D, { recursive: true });
await withBrowser({ width: 1280, height: 720, maxSeconds: 280 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute=1&libtrace=1`);
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 200);
  await startGame(b);
  const pick = await b.eval(`(() => {
    const I = game.interiors?.v2 || game.interiorsV2 || game.interiors;
    const L = (I.list || []).filter((s) => s.type === 'lobby' && s.W >= 8);
    const p = game.player.position;
    L.sort((a, b) => a.center.distanceTo(p) - b.center.distanceTo(p));
    const s = L[0];
    if (!s) return 'none';
    window.__st = s;
    game.timeExternal = true;
    game.timeOfDay = 14;
    const st = document.createElement('style');
    st.textContent = 'body > *:not(canvas) { visibility: hidden !important; }';
    document.head.appendChild(st);
    globalThis.__elevPlaced = [];
    game.teleport(s.center.x, undefined, s.center.z, 0);
    return JSON.stringify({ n: L.length, c: s.center.toArray(), W: s.W, D: s.D });
  })()`);
  console.log('lobby', pick);
  if (pick === 'none') return;
  await b
    .waitFor('(globalThis.__elevPlaced || []).length > 0', 60)
    .catch(() => {});
  const E = await b.eval(`(() => {
    const s = window.__st;
    const e = globalThis.__elevPlaced[globalThis.__elevPlaced.length - 1];
    if (!e) return 'none';
    const d = s.toWorld(e.p[0], e.p[2]);
    const f = s.toWorld(e.p[0] + Math.sin(e.yaw), e.p[2] + Math.cos(e.yaw)).sub(d);
    window.__E = { d, f };
    return JSON.stringify({ d: d.toArray(), f: f.toArray() });
  })()`);
  console.log('elevator', E);
  if (E === 'none') return;
  const views = [
    // [name, player offset along the door normal, camera offset, look offset, side]
    ['approach', 1.3, 2.6, -1.5, 0.6],
    ['cab_out', -1.1, -1.5, 3.0, 0.0],
    ['cab_in', 0.4, 0.5, -2.0, -0.5],
  ];
  for (const [name, pp, cp, lp, side] of views) {
    await b.eval(`(() => {
      const { d, f } = window.__E;
      const r = { x: f.z, z: -f.x };
      game.teleport(d.x + f.x * ${pp}, undefined, d.z + f.z * ${pp}, 0);
      game.cameraOverride = (dt, cam) => {
        cam.position.set(d.x + f.x * ${cp} + r.x * ${side}, d.y + 1.6, d.z + f.z * ${cp} + r.z * ${side});
        cam.lookAt(d.x + f.x * ${lp}, d.y + 1.2, d.z + f.z * ${lp});
        if (cam.fov !== 65) { cam.fov = 65; cam.updateProjectionMatrix(); }
        return true;
      };
      return 1;
    })()`);
    await b.sleep(3500);
    await b.screenshot(`${D}/game_${name}.jpg`);
    console.log('shot', name);
  }
  const errs = [...new Set(b.errors)];
  console.log('CONSOLE ERRORS', errs.length, errs.slice(0, 6).join('\n'));
});
process.exit(0);
