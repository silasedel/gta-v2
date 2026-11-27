#!/usr/bin/env node
// Payday loans strip-mall exterior shots (the robbery block's shop, block frame of src/story/sets/robberyBlock.js).
// Cameras are in the block frame (u east along 21st St, v toward the street, y up), HUD hidden.
//   node tools/v2/strip/shots.mjs --tag before|after [--out docs/v2/shots/strip_nov21] [--views lot,night,...] [--q '&x=1']
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++)
  if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
const OUT = o.out || 'docs/v2/shots/strip_nov21';
const TAG = o.tag || 'after';
fs.mkdirSync(OUT, { recursive: true });

// name: [from u, y, v], [look u, y, v], time of day
const VIEWS = {
  // the concept angle: standing at the lot's street edge, the facade running away on the right toward the building's left
  // (west) corner, the street on the left
  lot: [[13.5, 1.7, 11.9], [-5, 3.4, 3.6], 15.5],
  lot_gold: [[13.5, 1.7, 11.9], [-5, 3.4, 3.6], 17.6], // golden hour, low hard sun
  lot_sun: [[13.5, 1.7, 11.9], [-5, 3.6, 3.6], 13.5], // the concept angle at 13:30, hard sun, the overpass upper left
  stair: [[-14.5, 1.7, 9.5], [-9.6, 2.6, 1.5], 15.5], // the stair up the west side
  lot_w: [[-16, 1.7, 13.5], [2, 3.2, 0.5], 15.5], // from the west alley mouth, the street to the right
  lot_wide: [[-22, 2.2, 17], [0, 3.5, 0], 15.5],
  front: [[1, 1.7, 13], [0, 3, 0], 15.5],
  door: [[-1.5, 1.6, 8.6], [0, 1.6, 4.4], 15.5],
  side: [[16, 2.2, 14], [0, 3.5, 2], 15.5],
  aerial: [[-10, 30, 34], [2, 0, 2], 15.5],
  night: [[13.5, 1.7, 11.9], [-5, 3.4, 3.6], 21.5],
};
const pick = o.views ? o.views.split(',') : Object.keys(VIEWS);

await withBrowser({ width: 1600, height: 900, maxSeconds: 600 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute' + (o.q || ''));
  await startGame(b);
  await b.eval(`(async () => {
    const B = await import('/src/story/sets/robberyBlock.js'); window.__B = B;
    const s = B.spot('shopDoorOut'); game.teleport(s.x, undefined, s.z, s.heading);
    game.timeExternal = true; game.timeOfDay = 15.5;
    try { game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); } catch (e) {}
    try { game.interiorsV2?.pin?.(__B.SHOP_LOT, true); } catch (e) {}
    const css = document.createElement('style');
    css.textContent = 'body > *:not(canvas) { visibility: hidden !important; } #title, #ps-hud, #ps-hud * { display: none !important; }';
    document.head.appendChild(css);
    return 1; })()`);
  for (let i = 0; i < 90; i++) {
    const ok = await b.eval(`(() => { const s = __B.findStore(game, __B.SHOP_LOT); return !!(s && s.built && s.built.ready); })()`);
    if (ok) break;
    await b.sleep(1000);
  }
  // the strip mall builds when the camera comes within 900 m (textures, fonts, models): wait for it (unless ?strip=0)
  for (let i = 0; i < 120; i++) {
    const st = await b.eval(`(() => { const i = game.stripMall?.info?.() || []; return game.stripMall?.off ? 'off' : i.some((x) => x.tris) ? 'ok' : i.find((x) => x.failed)?.failed || 'wait'; })()`);
    if (st !== 'wait') {
      console.log('strip state', st);
      break;
    }
    await b.sleep(1000);
  }
  await b.sleep(4000);
  const info = await b.eval(`JSON.stringify(game.stripMall?.info?.() || null)`);
  console.log('strip', info);
  for (const name of pick) {
    const [f, l, tod] = VIEWS[name];
    await b.eval(`(() => {
      game.timeOfDay = ${tod};
      const F = __B.P(${f[0]}, ${f[2]}), L = __B.P(${l[0]}, ${l[2]});
      const gy = game.city.groundHeightAt?.(F.x, F.z) || 0;
      // park the player out of frame (behind the camera) so she never covers the building
      const Q = __B.P(${f[0]} - 3, ${f[2]} + 4);
      game.teleport(Q.x, undefined, Q.z, 0);
      const cam = game.camera;
      window.__hold = () => { cam.position.set(F.x, gy + ${f[1]}, F.z); cam.lookAt(L.x, gy + ${l[1]}, L.z); };
      if (!window.__holdOn) {
        window.__holdOn = true;
        const ren = game.renderer, orig = ren.render.bind(ren);
        ren.render = (sc, c) => { if (window.__hold && c === game.camera) window.__hold(); return orig(sc, c); };
      }
      return 1; })()`);
    await b.sleep(name === 'night' ? 4500 : 3000);
    const file = path.join(OUT, `${TAG}_${name}.png`);
    await b.screenshot(file);
    console.log('shot', file);
  }
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 8));
});
