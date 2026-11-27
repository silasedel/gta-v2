#!/usr/bin/env node
// Nov 22: the cash pickup (the user's banded twenties, mission/money_stack_20.glb) next to a health pickup, in the game.
//   node tools/v2/library/cash-pickup-shot.mjs [port]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const PORT = process.argv[2] || '5200';
const D = 'docs/v2/shots/elevator_nov22';
fs.mkdirSync(D, { recursive: true });
await withBrowser({ width: 1280, height: 720, maxSeconds: 240 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute=1`);
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 200);
  await startGame(b);
  const r = await b.eval(`(() => {
    game.timeExternal = true;
    game.timeOfDay = 13;
    const st = document.createElement('style');
    st.textContent = 'body > *:not(canvas) { visibility: hidden !important; }';
    document.head.appendChild(st);
    const p = game.player.position;
    const h = game.player.heading ?? 0;
    const fx = Math.sin(h), fz = Math.cos(h);
    const c = { x: p.x + fx * 2.2, y: p.y, z: p.z + fz * 2.2 };
    game.pickups.spawn('cash', c, { amount: 200 });
    game.pickups.spawn('health', { x: c.x + fz * 1.0, y: p.y, z: c.z - fx * 1.0 });
    window.__c = c;
    game.cameraOverride = (dt, cam) => { cam.position.set(c.x - fx * 1.6 + fz * 0.5, c.y + 1.0, c.z - fz * 1.6 - fx * 0.5); cam.lookAt(c.x + fz * 0.5, c.y + 0.25, c.z - fx * 0.5); return true; };
    return JSON.stringify(c);
  })()`);
  console.log('cash at', r);
  await b.sleep(4000);
  await b.screenshot(`${D}/cash_pickup_after.jpg`);
  const errs = [...new Set(b.errors)];
  console.log('CONSOLE ERRORS', errs.length, errs.slice(0, 6).join('\n'));
});
process.exit(0);
