#!/usr/bin/env node
// Strip-mall collider probe: lists the kit's colliders in the site frame and casts rays from just above the lot.
import { withBrowser, startGame } from '../browser.mjs';
await withBrowser({ width: 960, height: 540, maxSeconds: 300 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await startGame(b);
  await b.eval(`(async () => { const B = await import('/src/story/sets/robberyBlock.js'); window.__B = B;
    const s = B.P(-14, 9); game.teleport(s.x, undefined, s.z, 0); return 1; })()`);
  for (let i = 0; i < 90; i++) {
    if (await b.eval(`!!(game.stripMall?.built?.get?.('moneyshift')?.colliders)`)) break;
    await b.sleep(1000);
  }
  await b.sleep(3000);
  const out = await b.eval(`(() => {
    const h = game.stripMall.built.get('moneyshift');
    const F = __B.FRAME, c = Math.cos(F.heading), sn = Math.sin(F.heading);
    const loc = (x, z) => [+((x - F.x) * c - (z - F.z) * sn).toFixed(2), +((x - F.x) * sn + (z - F.z) * c).toFixed(2)];
    const cols = h.colliders.map((k) => { const t = k.translation(); const he = k.halfExtents?.(); return [loc(t.x, t.z), +t.y.toFixed(2), he && [he.x, he.y, he.z].map((v) => +v.toFixed(2))]; });
    const R = game.RAPIER, W = game.world;
    const hy = (u, v, y0 = 2.5) => { const p = __B.P(u, v); const ray = new R.Ray({ x: p.x, y: y0, z: p.z }, { x: 0, y: -1, z: 0 });
      const r = W.castRay(ray, 5, true); return r ? +(y0 - (r.toi ?? r.timeOfImpact)).toFixed(3) : null; };
    const rows = {};
    for (const u of [-6.9, -1.9, 0.1, 5.5]) { const row = []; for (let v = 5.2; v <= 12.4; v += 0.4) row.push(hy(u, v)); rows['u' + u] = row.join(' '); }
    return JSON.stringify({ n: cols.length, cols, rows, body: h.body.translation() });
  })()`);
  const o = JSON.parse(out);
  console.log('colliders', o.n, 'body', JSON.stringify(o.body));
  for (const c of o.cols) console.log('  ', JSON.stringify(c));
  for (const [k, v] of Object.entries(o.rows)) console.log(k, v);
});
