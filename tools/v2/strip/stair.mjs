#!/usr/bin/env node
// Strip-mall stair check: from the foot of the west stair, W held up the flight; reports the player's height (should
// end near the walkway level 4.25 m on the landing).
import { withBrowser, startGame } from '../browser.mjs';
await withBrowser({ width: 960, height: 540, maxSeconds: 420 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await startGame(b);
  await b.eval(`(async () => { const B = await import('/src/story/sets/robberyBlock.js'); window.__B = B;
    const s = B.P(-9.7, -2.4, 0); game.teleport(s.x, undefined, s.z, s.heading); return 1; })()`);
  for (let i = 0; i < 120; i++) {
    if (await b.eval(`!!(game.stripMall?.info?.()?.some((x) => x.tris))`)) break;
    await b.sleep(1000);
  }
  await b.sleep(4000);
  await b.eval(`(() => { const s = __B.P(-9.7, -2.4, 0); game.teleport(s.x, undefined, s.z, s.heading);
    return 1; })()`);
  await b.sleep(2500);
  await b.eval(`(() => { const P = game.player; P.heading = __B.FRAME.heading; game.cameraYaw = P.heading + Math.PI; game.cameraPitch = 0.1;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true })); return 1; })()`);
  let top = 0;
  for (let i = 0; i < 50; i++) {
    await b.sleep(500);
    const st = JSON.parse(await b.eval(`(() => { const p = game.player.position, F = __B.FRAME, c = Math.cos(F.heading), s = Math.sin(F.heading);
      return JSON.stringify({ u: +((p.x - F.x) * c - (p.z - F.z) * s).toFixed(2), v: +((p.x - F.x) * s + (p.z - F.z) * c).toFixed(2), y: +p.y.toFixed(2) }); })()`));
    top = Math.max(top, st.y);
    console.log('climb', i, JSON.stringify(st));
  }
  console.log('TOP HEIGHT', top);
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 6));
});
