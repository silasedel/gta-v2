#!/usr/bin/env node
// Ceiling fan (Nov 21 inbox model): before / after shots in the interiors preview. For each store type, tries variants
// until one places a fan (?libtrace=1 lists them), shoots it from below at eye height, then the same camera with
// ?libswap=0 (the old code fan).   node tools/v2/library/fan-shots.mjs [--only bar,payday] [--max 8]
import fs from 'node:fs';
import { withBrowser } from '../browser.mjs';
const a = process.argv.slice(2);
const arg = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
const ONLY = a.includes('--only') ? arg('--only').split(',') : null;
const MAX = Number(arg('--max', 8));
const D = 'docs/v2/shots/inbox_nov21';
fs.mkdirSync(D, { recursive: true });
const MODEL = arg('--model', 'ceiling_fan');
const NAME = arg('--name', 'fan');
const FD = Number(arg('--fd', 2.4)); // camera distance in front (negative: behind, for props facing a wall)
const EXTRA = arg('--q', ''); // extra preview query, e.g. '&kind=motel'
const TYPES = arg('--types', 'payday,bar,restaurant,cafe').split(',');
const url = (type, v, q) =>
  `http://127.0.0.1:5200/src/world/interiors/preview.html?type=${type}&n=1&v=${v}&hud=0&post=1&t=13${EXTRA}${q}`;

async function load(b, type, v, q) {
  await b.goto(url(type, v, q));
  try {
    await b.waitFor('window.ready === true', 150);
  } catch (e) {
    console.log('not ready', type, v);
  }
  await b.sleep(2500);
}
await withBrowser({ width: 1280, height: 800, maxSeconds: 900 }, async (b) => {
  const report = [];
  for (const type of TYPES) {
    if (ONLY && !ONLY.includes(type)) continue;
    let fan = null,
      v = 0;
    for (; v < MAX && !fan; v++) {
      await load(b, type, v, '&libtrace=1');
      const L = JSON.parse(
        (await b.eval('JSON.stringify(globalThis.__libPlaced || [])')) || '[]',
      );
      fan = L.find((o) => o.n === MODEL) || null;
    }
    if (!fan) {
      console.log(type, 'no fan in', MAX, 'variants');
      continue;
    }
    v--;
    const [x, y, z] = fan.p;
    // fans: stand 1.7 m away diagonally at eye height and look up; other models: 2.4 m in front of them
    const fy = Math.sin(fan.yaw),
      fz = Math.cos(fan.yaw);
    const cam =
        MODEL === 'ceiling_fan'
          ? [x + 1.25, 1.55, z + 1.1]
          : [x + fy * FD + fz * 0.6, 1.5, z + fz * FD - fy * 0.6],
      look = MODEL === 'ceiling_fan' ? [x, y + 0.2, z] : [x, y + 0.4, z];
    const shoot = async (mode) => {
      await b.eval(
        `(() => { const c = window.camera; c.position.set(${cam}); c.lookAt(${look}); c.fov = 60; c.updateProjectionMatrix(); return 1; })()`,
      );
      await b.sleep(900);
      await b.screenshot(`${D}/${NAME}_${type}_${mode}.jpg`);
    };
    await shoot('after');
    const tris = await b.eval('window.tris');
    await load(b, type, v, '&libswap=0');
    await shoot('before');
    report.push({ type, v, fan, tris });
    console.log('shot', type, 'v', v, JSON.stringify(fan));
  }
  fs.writeFileSync(`${D}/${NAME}_shots.json`, JSON.stringify(report, null, 1));
  const errs = [...new Set(b.errors)];
  console.log('CONSOLE ERRORS', errs.length, errs.slice(0, 8).join('\n'));
});
