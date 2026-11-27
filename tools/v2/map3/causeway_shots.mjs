#!/usr/bin/env node
// Nov 22: over-water roads straightened (tools/v2/map3/straighten_water_roads.py). For each spot: a shot from above, then a
// drive along the road at driver height (camera at 25 m/s along the runtime road graph edge) with a physics ray down every
// 0.25 s (deck collider under the lane center), and two driver-view shots on the way.
//   node tools/v2/map3/causeway_shots.mjs <port> <tag>
// Shots: docs/v2/shots/causeway_nov22/<spot>_<top|drive1|drive2>_<tag>.jpg; probe summary on stdout.
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const PORT = process.argv[2] || '5200';
const TAG = process.argv[3] || 'now';
const OUT = 'docs/v2/shots/causeway_nov22';
fs.mkdirSync(OUT, { recursive: true });
// [name, x, z (a point on the road), top camera height]
const SPOTS = [
  ['cr833_keys', -3735, 6395, 430],
  ['sw17th', 383, 1835, 190], // Miami: a short canal bridge that zigzagged too
];
await withBrowser({ width: 1280, height: 720, maxSeconds: 290 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute=1`);
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 200);
  await startGame(b);
  await b.eval(
    `(() => { game.timeExternal = true; game.timeOfDay = 13; try { game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); } catch (e) {} const st = document.createElement('style'); st.textContent = 'body > *:not(canvas) { visibility: hidden !important; }'; document.head.appendChild(st); game.wanted?.clear?.(); if (game.police) game.police.enabled = false; return 1; })()`,
  );
  for (const [name, x, z, h] of SPOTS) {
    const info = await b.eval(`(() => {
        game.teleport(${x}, undefined, ${z}, 0);
        const G = game.city.roadGraph;
        const r = G.nearestEdge(${x}, ${z}, {}, 200);
        if (!r) return 'none';
        const e = r.edge;
        const P = e.pts.map((p) => [p[0], p[1]]);
        const cum = [0];
        for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
        window.__cw = { P, cum, L: cum[cum.length - 1], probes: [], s: -1 };
        const m = P[Math.floor(P.length / 2)];
        return JSON.stringify({ n: P.length, L: cum[cum.length - 1], mid: m, a: P[0], b: P[P.length - 1] });
      })()`);
    console.log(name, info);
    if (info === 'none') continue;
    const I = JSON.parse(info);
    const [mx, mz] = I.mid;
    // top view: above the middle, looking down along the road (slight tilt so the deck reads)
    await b.eval(
      `(() => { game.cameraOverride = (dt, cam) => { cam.position.set(${mx}, ${h}, ${mz} + ${h * 0.25}); cam.lookAt(${mx}, 0, ${mz}); if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); } return true; }; return 1; })()`,
    );
    await b
      .waitFor(
        `(() => { const st = game.city.streamer; return !st || !st.readyAround || st.readyAround(${mx}, ${mz}, 300); })()`,
        40,
      )
      .catch(() => {});
    await b.sleep(3000);
    await b.screenshot(`${OUT}/${name}_top_${TAG}.jpg`);
    // drive: start 40 m before the edge's first point is not needed (the edge starts on land)
    await b.eval(`(() => {
        const W = window.__cw;
        W.s = 0;
        W.t = 0;
        const at = (s) => {
          let i = 1;
          while (i < W.cum.length - 1 && W.cum[i] < s) i++;
          const f = Math.min(1, Math.max(0, (s - W.cum[i - 1]) / (W.cum[i] - W.cum[i - 1] || 1)));
          return [W.P[i - 1][0] + (W.P[i][0] - W.P[i - 1][0]) * f, W.P[i - 1][1] + (W.P[i][1] - W.P[i - 1][1]) * f];
        };
        const R = game.RAPIER || window.RAPIER;
        game.cameraOverride = (dt, cam) => {
          W.s = Math.min(W.L, W.s + dt * 25);
          const [px, pz] = at(W.s);
          const [qx, qz] = at(Math.min(W.L, W.s + 40));
          const dy = game.city.elevated?.heightAt?.(px, pz, 30) ?? 0;
          cam.position.set(px, dy + 1.4, pz);
          cam.lookAt(qx, dy + 1.0, qz);
          if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); }
          W.t += dt;
          if (W.t > 0.25) {
            W.t = 0;
            let hitY = null;
            try {
              const h = game.world.castRay(new R.Ray({ x: px, y: dy + 1, z: pz }, { x: 0, y: -1, z: 0 }), 6, true);
              if (h) hitY = dy + 1 - (h.timeOfImpact ?? h.toi);
            } catch (e) {}
            W.probes.push([+px.toFixed(1), +pz.toFixed(1), +dy.toFixed(2), hitY === null ? null : +hitY.toFixed(2)]);
          }
          return true;
        };
        return 1;
      })()`);
    const L = I.L;
    for (const k of [1, 2]) {
      await b
        .waitFor(
          `window.__cw.s >= ${(L * (k === 1 ? 0.38 : 0.68)).toFixed(1)}`,
          Math.ceil(L / 10) + 20,
        )
        .catch(() => {});
      await b.screenshot(`${OUT}/${name}_drive${k}_${TAG}.jpg`);
    }
    await b
      .waitFor(`window.__cw.s >= ${(L - 1).toFixed(1)}`, Math.ceil(L / 10) + 20)
      .catch(() => {});
    const pr = JSON.parse(await b.eval('JSON.stringify(window.__cw.probes)'));
    const miss = pr.filter((p) => p[3] === null);
    const off = pr.filter((p) => p[3] !== null && Math.abs(p[3] - p[2]) > 0.45);
    console.log(
      name,
      'probes',
      pr.length,
      'no collider',
      miss.length,
      'off >0.45 m',
      off.length,
      JSON.stringify(miss.slice(0, 4)),
      JSON.stringify(off.slice(0, 4)),
    );
  }
  const errs = [...new Set(b.errors)];
  console.log('CONSOLE ERRORS', errs.length, errs.slice(0, 6).join('\n'));
});
process.exit(0);
