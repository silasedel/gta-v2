#!/usr/bin/env node
// Strip-mall site pick (downtown): storefront lots with a storefront across the street (for the cafe), a cross street
// just past the lot's west end (for the overpass to run along), no elevated deck nearby, and the curb distance in front.
import { withBrowser, startGame } from '../browser.mjs';
await withBrowser({ width: 800, height: 450, maxSeconds: 300 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await startGame(b);
  const out = await b.eval(`(() => {
    const C = game.city, E = C.elevated;
    const sfs = C.storefronts;
    const res = [];
    for (const sf of sfs) {
      if (!/Downtown/.test(sf.district || '')) continue;
      if (sf.w < 8 || sf.w > 12 || sf.d < 8.5) continue;
      const c = Math.cos(sf.facing), s = Math.sin(sf.facing);
      const P = (u, v) => [sf.x + u * c + v * s, sf.z - u * s + v * c];
      let deck = false;
      for (let u = -40; u <= 40 && !deck; u += 4) for (let v = -15; v <= 40 && !deck; v += 4) { const [x, z] = P(u, v); if (E.footprintAt?.(x, z)) deck = true; }
      if (deck) continue;
      // curb: first v (from the facade) where the street name appears
      let curb = null;
      for (let v = sf.d / 2; v < 30; v += 0.5) { const [x, z] = P(0, v); const r = C.roadGraph.nearestEdge(x, z); if (r && r.dist < (r.edge.width || 10) / 2) { curb = +v.toFixed(1); break; } }
      // cross street to the west (-u): a road whose name differs, within 6..22 m of the lot's west end
      let cross = null;
      for (let du = 4; du < 24 && !cross; du += 1) { const [x, z] = P(-sf.w / 2 - du, 0); const r = C.roadGraph.nearestEdge(x, z); if (r && r.dist < (r.edge.width || 10) / 2 && r.edge.name !== sf.street) cross = { du, name: r.edge.name, w: r.edge.width }; }
      if (!cross) continue;
      let across = null;
      for (const s2 of sfs) { if (s2 === sf) continue; const dx = s2.x - sf.x, dz = s2.z - sf.z; const v = dx * s + dz * c, u = dx * c - dz * s;
        if (v > 14 && v < 40 && Math.abs(u) < 16 && Math.cos(s2.facing - sf.facing) < -0.8) { across = { id: s2.id, u: +u.toFixed(1), v: +v.toFixed(1), w: s2.w, d: s2.d }; break; } }
      if (!across) continue;
      res.push({ id: sf.id, x: Math.round(sf.x), z: Math.round(sf.z), f: +sf.facing.toFixed(3), w: sf.w, d: sf.d, street: sf.street, bid: sf.buildingId, curb, cross, across });
    }
    return JSON.stringify(res);
  })()`);
  const r = JSON.parse(out);
  console.log('candidates', r.length);
  for (const x of r) console.log(JSON.stringify(x));
});
