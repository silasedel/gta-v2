#!/usr/bin/env node
// Overpass survey: the tallest viaducts on the map (pier soffit clearance), with the district and the nearest storefronts.
import { withBrowser, startGame } from '../browser.mjs';
await withBrowser({ width: 800, height: 450, maxSeconds: 300 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await startGame(b);
  const out = await b.eval(`(() => {
    const C = game.city, net = C.elevated.network, ch = new Map(net.chains.map((c) => [c.id, c]));
    const hist = {};
    for (const p of net.piers) { const k = Math.floor(+p.soffit || 0); hist[k] = (hist[k] || 0) + 1; }
    const tall = net.piers.filter((p) => +p.soffit >= 5.5).map((p) => {
      let nb = null; for (const sf of C.storefronts) { const d = Math.hypot(sf.x - p.x, sf.z - p.z); if (!nb || d < nb.d) nb = { d, sf }; }
      return [Math.round(p.x), Math.round(p.z), +(+p.soffit).toFixed(1), ch.get(p.chain)?.name || '', C.districtAt?.(p.x, p.z) || '', nb && nb.sf.id, nb && +nb.d.toFixed(0), nb && nb.sf.w];
    });
    return JSON.stringify({ hist, n: tall.length, tall: tall.filter((t, i) => i % 3 === 0).slice(0, 120) });
  })()`);
  const o = JSON.parse(out);
  console.log('soffit histogram', JSON.stringify(o.hist), 'tall', o.n);
  for (const t of o.tall) console.log(JSON.stringify(t));
});
