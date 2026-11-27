#!/usr/bin/env node
// Boat into a shore (Nov 25: "no invisible collisions in the water, you hit islands exactly at their visible edge").
// For each --line x0,z0,x1,z1 a center-console boat is spawned at (x0, z0) facing (x1, z1), Nico takes the helm and
// holds full throttle for --secs s. Every 0.25 s: distance along the line, forward speed, beached flag, and the drawn
// water at the bow; boatAground events. Reported: where the boat's speed first fell under half its peak, how far that is
// from the first drawn land along the line, and a still there.
//   node tools/v2/story/boat_shore_test.mjs --port 5219 --line -1796,4960,-1796,4860 [--secs 16]
// Report: docs/v2/reports/boat-shore.json; stills docs/v2/shots/showcase_nov25/qa/boatshore_<n>.jpg
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const lines = [];
const o = {};
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--line') lines.push(args[++i].split(',').map(Number));
  else if (args[i].startsWith('--')) {
    const k = args[i].slice(2);
    o[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
  }
}
const PORT = o.port || 5219;
const SECS = +(o.secs || 16);
const OUT = path.resolve('docs/v2/reports/boat-shore.json');
const DIR = path.resolve('docs/v2/shots/showcase_nov25/qa');

const report = { when: new Date().toISOString(), runs: [] };
await withBrowser(
  { width: 1280, height: 720, maxSeconds: 600 + lines.length * 120 },
  async (b) => {
    await b.goto(`http://127.0.0.1:${PORT}/?mute` + (o.q || ''));
    await b.waitFor(GAME_READY, 600);
    await startGame(b);
    let n = 0;
    for (const l of lines) {
      n++;
      const [x0, z0, x1, z1] = l;
      const h = Math.atan2(x1 - x0, z1 - z0);
      await b.eval(`(async () => {
      if (game.player.state.inVehicle) game.exitVehicle();
      game.teleport(${x0} + 2, null, ${z0}, ${h});
      await new Promise((r) => setTimeout(r, 6000));
      const boat = game.boatSystem.spawn('console', { x: ${x0}, z: ${z0} }, ${h}, {});
      window.__qb = { boat, rows: [], aground: [] };
      game.on('boatAground', (d) => window.__qb.aground.push({ t: performance.now(), speed: d.speed }));
      await new Promise((r) => setTimeout(r, 1500));
      game.enterVehicle(boat);
      return 1;
    })()`);
      await b.sleep(3000);
      await b.key('KeyW', true, 'w');
      const t0 = Date.now();
      while (Date.now() - t0 < SECS * 1000) {
        await b.sleep(250);
        await b.eval(`(() => {
        const q = window.__qb;
        const v = q.boat;
        const m = v.mesh.position;
        const along = (m.x - ${x0}) * Math.sin(${h}) + (m.z - ${z0}) * Math.cos(${h});
        const side = (m.x - ${x0}) * Math.cos(${h}) - (m.z - ${z0}) * Math.sin(${h});
        const bx = m.x + Math.sin(v.mesh.rotation.y) * 4;
        const bz = m.z + Math.cos(v.mesh.rotation.y) * 4;
        q.rows.push({ t: ${Date.now()} , along: +along.toFixed(1), side: +side.toFixed(1), v: +(v.speed || 0).toFixed(1), beached: !!v.beached, bowWater: game.city.isWater(bx, bz), inBoat: game.player.state.vehicle === v });
        return 1;
      })()`);
      }
      await b.key('KeyW', false, 'w');
      const run = JSON.parse(
        await b.eval(`JSON.stringify((() => {
        const q = window.__qb;
        let land = null;
        for (let t = 0; t < 300; t += 0.5) {
          const x = ${x0} + Math.sin(${h}) * t;
          const z = ${z0} + Math.cos(${h}) * t;
          if (!game.city.isWater(x, z)) { land = t; break; }
        }
        const peak = Math.max(...q.rows.map((r) => r.v));
        const i = q.rows.findIndex((r, k) => k > 4 && r.v < peak * 0.5 && q.rows[k - 1].v >= peak * 0.5);
        const stop = i >= 0 ? q.rows[i] : null;
        const last = q.rows[q.rows.length - 1];
        return { line: ${JSON.stringify(l)}, firstLand: land, peak, stop, last, bowAtStop: stop ? +(stop.along + 4).toFixed(1) : null,
          gapToLand: stop && land != null ? +(land - (stop.along + 4)).toFixed(1) : null, aground: q.aground.length, rows: q.rows.filter((_, k) => k % 2 === 0) };
      })())`),
      );
      const f = path.join(DIR, `boatshore_${n}.jpg`);
      await b.screenshot(f);
      run.still = path.relative(process.cwd(), f);
      report.runs.push(run);
      console.log(JSON.stringify({ ...run, rows: undefined }));
      await b.eval(
        `(() => { if (game.player.state.inVehicle) game.exitVehicle(); try { game.boatSystem.remove && game.boatSystem.remove(window.__qb.boat); } catch (e) {} return 1; })()`,
      );
    }
  },
);
fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
