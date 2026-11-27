#!/usr/bin/env node
// Overpass corridor check for a storefront frame: roads within 140 m (block frame polylines) and the buildings (id,
// height) under a strip u0..u1 for v -L..L, so a scenery viaduct along a cross street clears every building.
//   node tools/v2/strip/corridor.mjs --id 1418 --u -30,-10 --L 140
import { withBrowser, startGame } from '../browser.mjs';
const a = process.argv.slice(2);
const arg = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
const ID = +arg('--id');
const [U0, U1] = arg('--u', '-30,-10').split(',').map(Number);
const LL = +arg('--L', '140');
await withBrowser({ width: 800, height: 450, maxSeconds: 400 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await startGame(b);
  const out = await b.eval(`(async () => {
    const C = game.city, sf = C.storefronts.find((s) => s.id === ${ID});
    const F = { x: sf.x, z: sf.z, h: sf.facing }, c = Math.cos(F.h), s = Math.sin(F.h);
    const L = (x, z) => [+((x - F.x) * c - (z - F.z) * s).toFixed(1), +((x - F.x) * s + (z - F.z) * c).toFixed(1)];
    const P = (u, v) => ({ x: F.x + u * c + v * s, z: F.z - u * s + v * c });
    const roads = [];
    for (const e of C.roadGraph.edges) {
      const pts = e.points || e.pts || []; if (!pts.length) continue;
      const loc = pts.map((p) => L(p.x ?? p[0], p.z ?? p[1]));
      if (!loc.some(([u, v]) => Math.abs(u) < 140 && Math.abs(v) < 140)) continue;
      roads.push({ name: e.name, w: e.width, kind: e.kind, pts: loc });
    }
    // walk the corridor, loading tiles as we go (teleport every 40 m so colliderSourceAt has data)
    const rows = [];
    for (let v = -${LL}; v <= ${LL}; v += 4) {
      if ((v + ${LL}) % 40 === 0) { const p = P((${U0} + ${U1}) / 2, v); game.teleport(p.x, undefined, p.z, 0); await new Promise((r) => setTimeout(r, 2500)); }
      let row = (v + '').padStart(5) + ' ';
      for (let u = ${U0}; u <= ${U1}; u += 1) { const p = P(u, v);
        const q = C.colliderSourceAt(p.x, p.z, 0.5).find((t) => t.kind === 'building');
        row += q ? (q.h > 10.5 ? '#' : 'o') : '.'; }
      rows.push(row);
    }
    const near = C.storefronts.filter((t) => Math.hypot(t.x - F.x, t.z - F.z) < 45).map((t) => ({ id: t.id, at: L(t.x, t.z), f: +(t.facing - F.h).toFixed(2), w: t.w, d: t.d, bid: t.buildingId }));
    return JSON.stringify({ F, roads, rows, near });
  })()`);
  const o = JSON.parse(out);
  console.log('frame', JSON.stringify(o.F));
  for (const r of o.roads) console.log('road', JSON.stringify(r));
  console.log('corridor u ' + U0 + '..' + U1 + ' (# building > 10.5 m, o lower)');
  console.log(o.rows.join('\n'));
  for (const s of o.near) console.log('sf', JSON.stringify(s));
});
