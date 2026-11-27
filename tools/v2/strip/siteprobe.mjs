#!/usr/bin/env node
// Strip-mall site search: storefront lots near elevated viaduct piers (overpass columns) in the downtown districts,
// with the deck height overhead nearby and a storefront across the street (for the cafe).
import { withBrowser, startGame } from '../browser.mjs';
await withBrowser({ width: 960, height: 540, maxSeconds: 300 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await startGame(b);
  await b.sleep(3000);
  const out = await b.eval(`(() => {
    const C = game.city, E = C.elevated, net = E?.network;
    const piers = net?.piers || [];
    const sfs = C.storefronts || [];
    const res = [];
    const dists = {};
    for (const sf of sfs) { const d = sf.district || ''; dists[d] = (dists[d] || 0) + 1; }
    for (const sf of sfs) {
      if (!/Downtown|Overtown|Brickell|Edgewater|Little Havana|Miami Beach|South Beach|Wynwood|Liberty City/i.test(sf.district || '')) continue;
      if ((sf.w || 0) < 8 || (sf.w || 0) > 12 || (sf.d || 0) < 8.5) continue;
      const c = Math.cos(sf.facing), s_ = Math.sin(sf.facing);
      const g0 = C.groundHeightAt(sf.x, sf.z) || 0;
      // piers beside the building (along the facade), deck well above the street
      let hit = null;
      for (const p of piers) {
        const dx = p.x - sf.x, dz = p.z - sf.z, u = dx * c - dz * s_, v = dx * s_ + dz * c;
        if (Math.abs(u) < 12 || Math.abs(u) > 32 || v < -10 || v > 30) continue;
        const deck = p.soffit;
        if (deck == null || deck - g0 < 5 || deck - g0 > 16) continue;
        if (!hit || Math.abs(u) < Math.abs(hit.u)) hit = { u: +u.toFixed(1), v: +v.toFixed(1), deck: +(deck - g0).toFixed(1) };
      }
      if (!hit) continue;
      // the lot itself must not be under a deck
      if (E.footprintAt?.(sf.x, sf.z)) continue;
      const hb = 0;
      const fx = Math.sin(sf.facing), fz = Math.cos(sf.facing);
      let across = null;
      for (const s2 of sfs) { if (s2 === sf) continue; const dx = s2.x - sf.x, dz = s2.z - sf.z; const along = dx * fx + dz * fz, side = Math.abs(-dx * fz + dz * fx);
        if (along > 14 && along < 34 && side < 12 && Math.cos(s2.facing - sf.facing) < -0.8) { across = { id: s2.id, along: +along.toFixed(1), side: +side.toFixed(1), w: s2.w, d: s2.d }; break; } }
      res.push({ id: sf.id, x: +sf.x.toFixed(1), z: +sf.z.toFixed(1), f: +sf.facing.toFixed(3), w: sf.w, d: sf.d, street: sf.street, district: sf.district, bid: sf.buildingId, lib: !!globalThis.__libBuildings?.entries?.get(sf.buildingId), pier: hit, across });
    }
    return JSON.stringify({ piers: piers.length, dists, n: res.length, res: res.slice(0, 80) });
  })()`);
  const o = JSON.parse(out);
  console.log('piers', o.piers, 'candidates', o.n);
  console.log(JSON.stringify(o.dists));
  for (const r of o.res) console.log(JSON.stringify(r));
});
