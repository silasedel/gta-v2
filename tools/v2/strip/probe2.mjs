#!/usr/bin/env node
// Strip-mall site probe 2: physical ground heights (Rapier ray down) along block-frame lines, and the store's front line.
import { withBrowser, startGame } from '../browser.mjs';
await withBrowser({ width: 1280, height: 720, maxSeconds: 300 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await startGame(b);
  await b.eval(`(async () => { const B = await import('/src/story/sets/robberyBlock.js'); window.__B = B;
    const s = B.spot('shopDoorOut'); game.teleport(s.x, undefined, s.z, s.heading); return 1; })()`);
  for (let i = 0; i < 60; i++) { if (await b.eval(`!!(__B.findStore(game, 882)?.built?.ready)`)) break; await b.sleep(1000); }
  await b.sleep(4000);
  const out = await b.eval(`(() => {
    const R = game.RAPIER, W = game.world;
    const hy = (u, v) => { const p = __B.P(u, v); const ray = new R.Ray({ x: p.x, y: 12, z: p.z }, { x: 0, y: -1, z: 0 });
      const h = W.castRay(ray, 20, true); return h ? +(12 - (h.toi ?? h.timeOfImpact)).toFixed(3) : null; };
    const res = {};
    for (const u of [-20, -14, -12, -10, -9.5, 0, 9.5, 12, 20]) { const row = []; for (let v = 3; v <= 27; v += 0.5) row.push(hy(u, v)); res['u' + u] = row.join(' '); }
    const rowU = []; for (let u = -24; u <= 24; u += 0.5) rowU.push(hy(u, -6)); res['v-6'] = rowU.join(' ');
    const rowU2 = []; for (let u = -12; u <= 12; u += 0.25) rowU2.push(hy(u, 4.2)); res['v4.2'] = rowU2.join(' ');
    const s = __B.findStore(game, 882);
    const loc = (x, z) => { const F = __B.FRAME, dx = x - F.x, dz = z - F.z, c = Math.cos(F.heading), sn = Math.sin(F.heading); return [+(dx*c - dz*sn).toFixed(3), +(dx*sn + dz*c).toFixed(3)]; };
    const V = game.camera.position.constructor;
    res.storeFront = [s.toWorld(-s.W/2, s.D/2, new V()), s.toWorld(s.W/2, s.D/2, new V()), s.toWorld(0, -s.D/2, new V())].map(w => loc(w.x, w.z));
    res.store = { W: s.W, D: s.D, H: s.H, baseY: s.baseY, facing: s.facing, keys: Object.keys(s).slice(0, 60) };
    res.heist = s.heist && { door: s.heist.door, room: s.heist.room };
    return JSON.stringify(res);
  })()`);
  const o = JSON.parse(out);
  for (const [k, v] of Object.entries(o)) console.log(k, typeof v === 'string' ? v : JSON.stringify(v));
});
