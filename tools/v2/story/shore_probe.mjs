#!/usr/bin/env node
// Shore collision probe (Nov 25): along a line from open water to a shore, every 2 m: the drawn ground height
// (city.groundHeightAt), drawn water (city.isWater), the sea, and the top of the physics world under the point (a ray
// down from 6 m, the player excluded) with what it hit (collider shape type, the body's user data / tag). A collider top
// above the hull's bottom (sea - 0.6 m) on drawn water is an invisible wall for a boat.
//   node tools/v2/story/shore_probe.mjs --port 5219 --line x0,z0,x1,z1 [--line ...] [--wait 25]
// Report: docs/v2/reports/shore-probe.json
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const lines = [];
const o = {};
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--line') lines.push(args[++i].split(',').map(Number));
  else if (args[i].startsWith('--')) {
    const k = args[i].slice(2);
    o[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
  }
}
const PORT = o.port || 5219;
const OUT = path.resolve(String(o.out || 'docs/v2/reports/shore-probe.json'));

const PROBE = (l) => `JSON.stringify((() => {
  const [x0, z0, x1, z1] = ${JSON.stringify(l)};
  const c = game.city;
  const R = game.RAPIER;
  const W = game.world;
  const len = Math.hypot(x1 - x0, z1 - z0);
  const out = [];
  for (let t = 0; t <= len; t += 2) {
    const x = x0 + ((x1 - x0) * t) / len;
    const z = z0 + ((z1 - z0) * t) / len;
    const row = { t, water: c.isWater(x, z), gy: +c.groundHeightAt(x, z).toFixed(2) };
    try {
      const hit = W.castRay(new R.Ray({ x, y: 6, z }, { x: 0, y: -1, z: 0 }), 20, true, undefined, undefined, game.player.collider || undefined);
      if (hit) {
        const toi = hit.timeOfImpact ?? hit.toi;
        row.colY = +(6 - toi).toFixed(2);
        const col = hit.collider;
        row.shape = col && col.shape ? col.shape.type : null;
        const body = col && col.parent && col.parent();
        const ud = (body && body.userData) || (col && col.userData) || null;
        row.tag = ud ? String(ud.kind || ud.type || ud.tag || ud.name || JSON.stringify(ud)).slice(0, 40) : null;
        row.handle = col ? col.handle : null;
      }
    } catch (e) {
      row.err = String(e).slice(0, 80);
    }
    out.push(row);
  }
  return { line: [x0, z0, x1, z1], sea: c.seaLevel, rows: out };
})())`;

const report = { when: new Date().toISOString(), lines: [] };
await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute` + (o.q || ''));
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  for (const l of lines) {
    // stand on the line's middle so the tiles and their colliders around it are built
    const mx = (l[0] + l[2]) / 2;
    const mz = (l[1] + l[3]) / 2;
    await b.eval(`(game.teleport(${mx}, null, ${mz}, 0), 1)`);
    await b.sleep(Number(o.wait || 25) * 1000);
    const r = JSON.parse(await b.eval(PROBE(l), 120000));
    report.lines.push(r);
    const wall = r.rows.filter(
      (x) => x.water && x.colY != null && x.colY > r.sea - 0.6,
    );
    console.log(
      `line ${l.join(',')}: ${r.rows.length} points, collider above the hull bottom on drawn water at ${wall.length}`,
    );
    for (const x of r.rows) console.log('  ', JSON.stringify(x));
  }
});
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
