// Library model overlap audit: every library model drawn (not reserved / skipped) against the road surface and every
// other building footprint, across the city's library districts; plus the reservation and skip counts.
const AUDIT = `(() => { const L = globalThis.__libBuildings, C = game.city, D = game.miamiData, TS = D.tileSize || 200; const out = window.__audit || (window.__audit = { checked: 0, road: [], building: [], seen: new Set() });
  const inPoly = (x, z, P) => { let a = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) a = !a; } return a; };
  for (const [id, e] of L.entries) { if (!e.L || e._res || out.seen.has(id)) continue; out.seen.add(id); out.checked++; const R = e.L.rect, cx = e.x, cz = e.z;
    const S = R.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz) || 1; return [x + (cx - x) / l * 0.4, z + (cz - z) / l * 0.4]; });
    for (let i = 0; i < 4; i++) S.push([(S[i][0] + S[(i + 1) % 4][0]) / 2, (S[i][1] + S[(i + 1) % 4][1]) / 2]);
    let road = false; for (const [x, z] of S) { const ne = C.roadGraph.nearestEdge(x, z, {}, 20); if (ne && ne.dist < (ne.edge.width || 7) / 2 - 0.3 && !ne.edge.elevated && !ne.edge.bridge) { road = true; break; } }
    if (road) { out.road.push([e.name, Math.round(e.x), Math.round(e.z)]); continue; }
    const t = D.getTile(Math.floor(cx / TS), Math.floor(cz / TS)); let hit = null;
    for (const b of t?.buildings || []) { if (b.id === id || !b.rings?.[0] || (b.minH || 0) > 0.5) continue; const P = b.rings[0]; if (S.some(([x, z]) => inPoly(x, z, P)) || P.some(([x, z]) => inPoly(x, z, R))) { hit = b.id; break; } }
    if (hit != null) out.building.push([e.name, Math.round(e.x), Math.round(e.z), hit]); }
  return { checked: out.checked, road: out.road.length, building: out.building.length, ex: [...out.road.slice(0, 4), ...out.building.slice(0, 4)], skipped: L.stats().skipped, reserve: game.reserve?.stats?.() }; })()`;
const SPOTS = [
  ['downtown', 407, -110],
  ['brickell', 0, 1760],
  ['havana', -660, -55],
  ['edgewater', 308, -1452],
  ['liberty', -528, -1232],
  ['southbeach', 2398, 660],
  ['gardens', 715, -3080],
];
export default SPOTS.map(([n, x, z]) => ({
  name: 'audit ' + n,
  eval: `(() => { game.teleport(${x}, undefined, ${z}, 0); return 1; })()`,
  wait: 14,
}))
  .flatMap((s, i) => [s, { name: 'result ' + SPOTS[i][0], eval: AUDIT }])
  .concat([
    {
      // the South Beach wading shelf (swimming track): depth at 5 / 10 / 14 / 20 m out from the waterline
      name: 'shelf',
      eval: `(() => { game.teleport(2745, undefined, 600, 0); return 1; })()`,
      wait: 10,
    },
    {
      name: 'shelf depth',
      eval: `(() => { const C = game.city; let sx = null; for (let x = 2600; x < 3300; x += 0.5) if (C.isWater(x, 600)) { sx = x; break; } const out = {}; for (const d of [5, 10, 14, 20]) out[d] = +((C.seaLevel ?? -0.12) - C.seabed.heightAt(sx + d, 600)).toFixed(2); return { shoreX: sx, depth: out }; })()`,
    },
  ]);
