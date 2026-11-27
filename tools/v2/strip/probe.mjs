#!/usr/bin/env node
// Strip-mall site probe: an ASCII raster (block frame, 1 m) of the building ids around the payday shop, plus ground heights.
import { withBrowser, startGame } from '../browser.mjs';
await withBrowser({ width: 1280, height: 720, maxSeconds: 300 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await startGame(b);
  await b.eval(`(async () => { const B = await import('/src/story/sets/robberyBlock.js'); window.__B = B;
    const s = B.spot('shopDoorOut'); game.teleport(s.x, undefined, s.z, s.heading); return 1; })()`);
  for (let i = 0; i < 60; i++) {
    if (await b.eval(`!!(__B.findStore(game, 882)?.built?.ready)`)) break;
    await b.sleep(1000);
  }
  await b.sleep(3000);
  const out = await b.eval(`(() => {
    const ids = new Map(); let sym = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; const rows = [];
    for (let v = -40; v <= 30; v += 1) { let row = (v+'').padStart(4) + ' ';
      for (let u = -50; u <= 50; u += 1) { const p = __B.P(u, v);
        const s = game.city.colliderSourceAt(p.x, p.z, 0.5).find(q => q.kind === 'building');
        if (!s) { row += (u === 0 ? '|' : '.'); continue; }
        if (!ids.has(s.id)) ids.set(s.id, { c: sym[ids.size % sym.length], h: s.h, lib: !!globalThis.__libBuildings?.entries?.get(s.id) });
        row += ids.get(s.id).c; }
      rows.push(row); }
    const gh = []; for (const v of [0, 4, 5, 6, 8, 10, 12, 13, 14, 15, 16, 18, 20]) { const p = __B.P(0, v); gh.push([v, +game.city.groundHeightAt(p.x, p.z).toFixed(3)]); }
    const gu = []; for (const u of [-45,-40,-30,-20,-10,0,10,20,30]) { const p = __B.P(u, 8); gu.push([u, +game.city.groundHeightAt(p.x, p.z).toFixed(3)]); }
    return JSON.stringify({ ids: [...ids.entries()], rows, gh, gu, storeH: __B.findStore(game, 882).sf.h });
  })()`);
  const o = JSON.parse(out);
  console.log(o.rows.join('\n'));
  console.log(JSON.stringify(o.ids));
  console.log('ground v', JSON.stringify(o.gh), 'ground u@v8', JSON.stringify(o.gu));
});
