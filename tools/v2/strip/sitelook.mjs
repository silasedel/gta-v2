#!/usr/bin/env node
// Strip-mall site search: an aerial and a street view of candidate storefront lots (by id).
//   node tools/v2/strip/sitelook.mjs --ids 3927,4031 --out <dir>
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, startGame } from '../browser.mjs';
const a = process.argv.slice(2);
const ids = a[a.indexOf('--ids') + 1].split(',').map(Number);
const OUT = a.includes('--out') ? a[a.indexOf('--out') + 1] : '.';
fs.mkdirSync(OUT, { recursive: true });
await withBrowser({ width: 1280, height: 720, maxSeconds: 600 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await startGame(b);
  await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 13.5;
    const css = document.createElement('style'); css.textContent = 'body > *:not(canvas) { visibility: hidden !important; }'; document.head.appendChild(css);
    const ren = game.renderer, orig = ren.render.bind(ren);
    ren.render = (sc, c) => { if (window.__hold && c === game.camera) window.__hold(); return orig(sc, c); }; return 1; })()`);
  for (const id of ids) {
    const info = await b.eval(`(() => { const sf = game.city.storefronts.find((s) => s.id === ${id}); if (!sf) return null;
      game.teleport(sf.x + Math.sin(sf.facing) * 8, undefined, sf.z + Math.cos(sf.facing) * 8, sf.facing);
      return JSON.stringify({ x: sf.x, z: sf.z, f: sf.facing, street: sf.street }); })()`);
    if (!info) continue;
    await b.sleep(9000);
    for (const [name, back, up, side] of [['air', 40, 38, 10], ['street', 22, 1.8, 14]]) {
      await b.eval(`(() => { const sf = game.city.storefronts.find((s) => s.id === ${id});
        const fx = Math.sin(sf.facing), fz = Math.cos(sf.facing), rx = Math.cos(sf.facing), rz = -Math.sin(sf.facing);
        const cx = sf.x + fx * ${back} + rx * ${side}, cz = sf.z + fz * ${back} + rz * ${side};
        const gy = game.city.groundHeightAt(cx, cz) || 0;
        window.__hold = () => { game.camera.position.set(cx, gy + ${up}, cz); game.camera.lookAt(sf.x, ${name === 'air' ? 0 : 5}, sf.z); }; return 1; })()`);
      await b.sleep(2500);
      await b.screenshot(path.join(OUT, `site_${id}_${name}.png`));
    }
    console.log(id, info);
  }
});
