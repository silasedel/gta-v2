#!/usr/bin/env node
// Strip-mall site probe for any storefront id: building-id raster (1 m, storefront frame: u along the facade, v toward
// the street), ground heights (ray), overpass piers / deck heights and the storefronts around, in that frame.
//   node tools/v2/strip/probe3.mjs --id 1285
import { withBrowser, startGame } from '../browser.mjs';
const a = process.argv.slice(2);
const IDS = a[a.indexOf('--id') + 1].split(',').map(Number);
await withBrowser({ width: 960, height: 540, maxSeconds: 400 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await startGame(b);
  for (const ID of IDS) {
  console.log('==== storefront', ID);
  await b.eval(`(() => { const sf = game.city.storefronts.find((s) => s.id === ${ID});
    window.__F = { x: sf.x, z: sf.z, heading: sf.facing };
    window.__P = (u, v) => ({ x: __F.x + u * Math.cos(__F.heading) + v * Math.sin(__F.heading), z: __F.z - u * Math.sin(__F.heading) + v * Math.cos(__F.heading) });
    window.__L = (x, z) => { const dx = x - __F.x, dz = z - __F.z, c = Math.cos(__F.heading), s = Math.sin(__F.heading); return [+(dx * c - dz * s).toFixed(1), +(dx * s + dz * c).toFixed(1)]; };
    const p = __P(0, 9); game.teleport(p.x, undefined, p.z, 0); return 1; })()`);
  await b.sleep(14000);
  const out = await b.eval(`(() => {
    const C = game.city, E = C.elevated, R = game.RAPIER, W = game.world;
    const ids = new Map(); const sym = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; const rows = [];
    for (let v = -30; v <= 36; v += 2) { let row = (v + '').padStart(4) + ' ';
      for (let u = -40; u <= 40; u += 1) { const p = __P(u, v);
        const s = C.colliderSourceAt(p.x, p.z, 0.5).find((q) => q.kind === 'building');
        const deck = E.footprintAt?.(p.x, p.z);
        if (!s) { row += deck ? (deck.type === 2 ? '=' : '-') : (u === 0 ? '|' : '.'); continue; }
        if (!ids.has(s.id)) ids.set(s.id, { c: sym[ids.size % sym.length], h: s.h, lib: !!globalThis.__libBuildings?.entries?.get(s.id) });
        row += ids.get(s.id).c; }
      rows.push(row); }
    const hy = (u, v, y0 = 30) => { const p = __P(u, v); const ray = new R.Ray({ x: p.x, y: y0, z: p.z }, { x: 0, y: -1, z: 0 });
      const h = W.castRay(ray, 60, true); return h ? +(y0 - (h.toi ?? h.timeOfImpact)).toFixed(2) : null; };
    const gv = []; for (let v = -2; v <= 36; v += 1) gv.push(hy(0, v, 2.5));
    const piers = (E.network.piers || []).filter((p) => Math.hypot(p.x - __F.x, p.z - __F.z) < 70).map((p) => ({ at: __L(p.x, p.z), soffit: p.soffit && +(+p.soffit).toFixed(1), deck: E.heightAt(p.x, p.z, 50) && +E.heightAt(p.x, p.z, 50).toFixed(1), cols: p.cols, r: p.r }));
    const sfs = C.storefronts.filter((s) => Math.hypot(s.x - __F.x, s.z - __F.z) < 60).map((s) => ({ id: s.id, at: __L(s.x, s.z), f: +(s.facing - __F.heading).toFixed(2), w: s.w, d: s.d, bid: s.buildingId, kind: s.kind, street: s.street }));
    return JSON.stringify({ F: __F, ids: [...ids.entries()], rows, gv, piers, sfs });
  })()`);
  const o = JSON.parse(out);
  console.log('frame', JSON.stringify(o.F));
  console.log(o.rows.join('\n'));
  console.log(JSON.stringify(o.ids));
  console.log('ground u0 v=-2..36', o.gv.join(' '));
  for (const p of o.piers) console.log('pier', JSON.stringify(p));
  for (const s of o.sfs) console.log('sf', JSON.stringify(s));
  }
});
