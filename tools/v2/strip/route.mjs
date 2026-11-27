#!/usr/bin/env node
// Strip-mall escape route check (no mission, no police): walks the robbery escape route over the strip mall (west stair,
// walkway, roof stair, roof, fire escape, under the overpass) the way the story test drives her, and logs the height
// reached at every point, so the route geometry can be checked apart from the chase.
//   node tools/v2/strip/route.mjs
import { withBrowser, startGame } from '../browser.mjs';
const ROUTE = [
  [0.2, 6.2], [-8.4, 6.0], [-10.95, 6.0], [-10.95, -3.0], [-9.7, -3.0],
  [-9.7, 4.4], [-9.7, 6.0], [-8.4, 6.0], [0, 6.0], [8.6, 6.0], [10.4, 6.0], [10.65, 5.2],
  [10.65, -1.9], [10.65, -2.45], [9.4, -2.45], [7.6, -2.45],
  [6, -3], [2.6, -6.3], [-4.5, -7.2], [-7.6, -8.45], [-8.6, -8.45], [-10.4, -8.45], [-11.0, -8.6],
  [-10.45, -9.1], [-10.45, -15.6], [-11.1, -16.2], [-11.65, -15.4], [-11.65, -9.2], [-11.7, -8.0],
  [-16, -10], [-19.5, -30], [-19.5, -46],
];
await withBrowser({ width: 960, height: 540, maxSeconds: 480 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await startGame(b);
  await b.eval(`(async () => { const B = await import('/src/story/sets/robberyBlock.js'); window.__B = B;
    const s = B.P(0.6, 8.4, -Math.PI / 2); game.teleport(s.x, undefined, s.z, s.heading); return 1; })()`);
  for (let i = 0; i < 120; i++) {
    if (await b.eval(`!!(game.stripMall?.info?.()?.some((x) => x.tris))`)) break;
    await b.sleep(1000);
  }
  await b.sleep(5000);
  await b.eval(`(() => { const s = __B.P(0.6, 8.4, -Math.PI / 2); game.teleport(s.x, undefined, s.z, s.heading); return 1; })()`);
  await b.sleep(3000);
  const out = await b.eval(`(async () => {
    const P = game.player, log = [];
    const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true }));
    const loc = () => { const F = __B.FRAME, c = Math.cos(F.heading), s = Math.sin(F.heading), dx = P.position.x - F.x, dz = P.position.z - F.z; return [+(dx * c - dz * s).toFixed(2), +(dx * s + dz * c).toFixed(2), +P.position.y.toFixed(2)]; };
    key('KeyW', true);
    try {
      for (const pt of ${JSON.stringify(ROUTE)}) {
        const w = __B.P(pt[0], pt[1]);
        let best = 1e9, t0 = performance.now(), ok = true;
        for (;;) {
          const dx = w.x - P.position.x, dz = w.z - P.position.z, d = Math.hypot(dx, dz);
          if (d < 0.6) break;
          if (d < best - 0.15) { best = d; t0 = performance.now(); }
          if (performance.now() - t0 > 5000) { ok = false; break; }
          game.cameraYaw = Math.atan2(dx, dz) + Math.PI;
          game.cameraPitch = 0.22;
          await new Promise((r) => setTimeout(r, 40));
        }
        log.push({ pt, ok, at: loc() });
        if (!ok) break;
      }
    } finally { key('KeyW', false); }
    return JSON.stringify(log);
  })()`);
  for (const l of JSON.parse(out)) console.log(l.ok ? 'ok   ' : 'STUCK', JSON.stringify(l.pt), '-> at', JSON.stringify(l.at));
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 5));
});
