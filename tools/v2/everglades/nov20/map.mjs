#!/usr/bin/env node
// Everglades nov20: top-down water / district dump of a window (pick the spring-run showcase and the tour route).
//   node tools/v2/everglades/nov20/map.mjs X0 Z0 SIZE CELL out.png
import fs from 'node:fs';
import { withBrowser, GAME_READY } from '../../browser.mjs';
const [X0, Z0, SIZE, CELL, OUT] = process.argv.slice(2);
await withBrowser({ width: 800, height: 600, maxSeconds: 600 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await b.waitFor(GAME_READY, 480);
  const r = await b.eval(`(() => {
    const c = game.city, X0 = ${X0}, Z0 = ${Z0}, S = ${CELL}, N = Math.round(${SIZE} / S);
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'); const im = g.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = X0 + i * S, z = Z0 + j * S, k = (j * N + i) * 4;
      const w = c.isWater(x, z), d = /Everglades|Big Cypress/.test(c.districtAt(x, z) || '');
      const rgb = w ? (d ? [40, 150, 160] : [30, 60, 110]) : (d ? [120, 130, 80] : [70, 70, 70]);
      im.data.set([...rgb, 255], k); }
    g.putImageData(im, 0, 0); g.strokeStyle = '#ff3030';
    for (const e of c.roadGraph.edges) { g.beginPath(); e.pts.forEach((p, n) => { const px = (p[0] - X0) / S, py = (p[1] - Z0) / S; n ? g.lineTo(px, py) : g.moveTo(px, py); }); g.stroke(); }
    g.fillStyle = '#fff'; g.font = '10px sans-serif';
    const step = Math.max(100, Math.round(${SIZE} / 8 / 100) * 100);
    for (let x = Math.ceil(X0 / step) * step; x < X0 + ${SIZE}; x += step) for (let z = Math.ceil(Z0 / step) * step; z < Z0 + ${SIZE}; z += step) { g.fillRect((x - X0) / S, (z - Z0) / S, 2, 2); g.fillText(x + ',' + z, (x - X0) / S + 2, (z - Z0) / S - 2); }
    const sites = (game.everglades?.parts?.camps?.sites || []).map((s) => [s.id, Math.round(s.x), Math.round(s.z), +(s.heading || 0).toFixed(2)]);
    return { url: cv.toDataURL('image/png'), sites };
  })()`);
  fs.writeFileSync(OUT, Buffer.from(r.url.split(',')[1], 'base64'));
  console.log(JSON.stringify(r.sites));
});
