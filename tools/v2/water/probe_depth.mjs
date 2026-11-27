#!/usr/bin/env node
// Water depth probe (user, Nov 20: "Nico walks waist-deep in the middle of the ocean"). V2 test browser only.
//   node tools/v2/water/probe_depth.mjs [--span 2400] [--step 30] [--q "&foo=1"]
// 1. Scans the map's water around the spawn: swim-floor depth histogram, and cells >= 48 m from land that are wadeable.
// 2. Teleports into open water and walks a line from the nearest shore outward, reading the player's water depth,
//    swim state and the drawn seabed (no walking on the deep floor: depth > 1.3 m must swim).
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const a = process.argv.slice(2),
  o = {};
for (let i = 0; i < a.length; i++)
  if (a[i].startsWith('--'))
    o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
const TAG = o.tag || 'now';
fs.mkdirSync('docs/v2/shots/water_nov20', { recursive: true });
await withBrowser({ width: 960, height: 540, maxSeconds: 420 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q || ''));
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 300);
  if (!(await startGame(b))) console.log('WARN: title did not close');
  const scan = JSON.parse(
    await b.eval(`(() => {
    const c = game.city, d = game.miamiData, p = game.player.position;
    const SPAN = ${+(o.span || 2400)}, STEP = ${+(o.step || 30)};
    const landDist = (x, z) => { for (let r = 8; r <= 160; r += 8) for (let k = 0; k < 16; k++) {
      const an = k / 16 * Math.PI * 2; if (!c.isWater(x + Math.sin(an) * r, z + Math.cos(an) * r)) return r; } return 999; };
    const hist = {}, far = [];
    let n = 0, open = null;
    for (let x = p.x - SPAN / 2; x < p.x + SPAN / 2; x += STEP) for (let z = p.z - SPAN / 2; z < p.z + SPAN / 2; z += STEP) {
      if (!c.isWater(x, z)) continue;
      n++;
      const sbd = c.seabedDepthAt(x, z), ld = landDist(x, z);
      const b = Math.min(6, Math.floor(sbd)); hist[b] = (hist[b] || 0) + 1;
      if (ld >= 48 && sbd < 1.4 && far.length < 30) far.push({ x: Math.round(x), z: Math.round(z), sbd: +sbd.toFixed(2), ld, kind: d.waterKindAt?.(x, z) });
      if (!open && ld >= 96 && ld < 999) open = { x, z, ld };
    }
    return JSON.stringify({ spawn: [+p.x.toFixed(0), +p.z.toFixed(0)], n, hist, nFar: far.length, far, open, district: c.districtAt?.(p.x, p.z),
      water: !!game.water, rip: game.water?.ripples?.rect?.toArray?.() });
  })()`),
  );
  console.log('SCAN', JSON.stringify(scan));
  const tgt = o.at
    ? o.at.split(',').map(Number)
    : scan.far[0]
      ? [scan.far[0].x, scan.far[0].z]
      : scan.open
        ? [scan.open.x, scan.open.z]
        : null;
  if (!tgt) return;
  await b.eval(`(game.teleport(${tgt[0]}, -0.12, ${tgt[1]}, 0), 1)`);
  await b.sleep(6000);
  const prof = JSON.parse(
    await b.eval(`(() => { const c = game.city, out = [];
      for (let s = -40; s <= 40; s += 8) { const x = ${tgt[0]} + s, z = ${tgt[1]};
        out.push({ s, w: c.isWater(x, z), sbd: +c.seabedDepthAt(x, z).toFixed(2), seabed: +(c.seabed?.heightAt?.(x, z) ?? NaN).toFixed(2), ground: +(c.groundHeightAt(x, z, 0) ?? NaN).toFixed(2), terr: +(c.terrain?.heightAt?.(x, z) ?? NaN).toFixed(2) }); }
      const P = game.player; return JSON.stringify({ out, feet: P.position.y, depth: P.waterDepth, swim: P.swimming, dbg: P.waterDbg || null }); })()`),
  );
  console.log('PROFILE', JSON.stringify(prof));
  await b.screenshot(`docs/v2/shots/water_nov20/probe_${TAG}.jpg`);
  if (b.errors.length)
    console.log('ERRORS', [...new Set(b.errors)].slice(0, 8));
});
process.exit(0);
