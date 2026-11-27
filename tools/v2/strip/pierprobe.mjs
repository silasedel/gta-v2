#!/usr/bin/env node
// Overpass survey: viaduct piers near the downtown storefronts (deck height above the ground, chain names).
import { withBrowser, startGame } from '../browser.mjs';
await withBrowser({ width: 960, height: 540, maxSeconds: 300 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await startGame(b);
  await b.sleep(2000);
  const out = await b.eval(`(() => {
    const C = game.city, E = C.elevated, net = E.network;
    const sfs = C.storefronts.filter((s) => /Downtown|Overtown|Brickell|Edgewater/.test(s.district || ''));
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const s of sfs) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z); }
    const ch = new Map(net.chains.map((c) => [c.id, c]));
    const rows = [];
    for (const p of net.piers) {
      if (p.x < x0 - 50 || p.x > x1 + 50 || p.z < z0 - 50 || p.z > z1 + 50) continue;
      const g = C.groundHeightAt(p.x, p.z) || 0;
      const d1 = E.heightAt(p.x, p.z), d2 = E.heightAt(p.x, p.z, 80);
      const c = ch.get(p.chain);
      let nb = null;
      for (const sf of C.storefronts) { const d = Math.hypot(sf.x - p.x, sf.z - sf.z * 0 - p.z); if (!nb || d < nb.d) nb = { d, sf }; }
      const sf = nb.sf, cc = Math.cos(sf.facing), ss = Math.sin(sf.facing), dx = p.x - sf.x, dz = p.z - sf.z;
      rows.push([Math.round(p.x), Math.round(p.z), +(g).toFixed(1), p.soffit && +(+p.soffit).toFixed(1), p.bank, c?.name || '', c?.kind || '', sf.id, +nb.d.toFixed(1), +(dx * cc - dz * ss).toFixed(1), +(dx * ss + dz * cc).toFixed(1), sf.w, sf.d, sf.district]);
    }
    return JSON.stringify({ box: [x0, x1, z0, z1].map(Math.round), n: rows.length, rows: rows.filter((r) => r[8] < 45).slice(0, 120), chainKeys: Object.keys(net.chains[0] || {}).slice(0, 30) });
  })()`);
  const o = JSON.parse(out);
  console.log('box', o.box, 'piers', o.n, 'chain keys', o.chainKeys.join(','));
  for (const r of o.rows) console.log(JSON.stringify(r));
});
