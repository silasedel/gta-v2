#!/usr/bin/env node
// Seagull showcase shots (Nov 25): docs/v2/shots/showcase_nov25/gulls/
//   bay_*   gulls circling over the bay off the Key Largo shore, a raft on the water, a group on the shore
//   boat_*  the player's center console driven through a raft: the gulls lift off to the side and over the boat
//   hit_*   a gull that cannot swerve meets the moving boat: it tumbles onto the deck or into the water
// Prints a JSON report (gull stats, the hit gull's fate, fps, console errors).
//   node tools/v2/wildlife/gulls_shots.mjs [--port 5218] [--only bay,boat,hit]
import fs from 'node:fs';
import { withBrowser, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1];
}
const PORT = o.port || 5218;
const ONLY = (o.only || 'bay,boat,hit').split(',');
const OUT = 'docs/v2/shots/showcase_nov25/gulls';
fs.mkdirSync(OUT, { recursive: true });
const rep = { scenes: {} };

await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute`);
  await startGame(b);
  await b.eval(
    `(() => { game.timeOfDay = 10.2; game.timeExternal = true; return 1; })()`,
  );
  const shot = (name) => b.screenshot(`${OUT}/${name}.jpg`, { quality: 84 });
  const stats = () =>
    b.eval('JSON.stringify(game.gulls.stats)').then(JSON.parse);
  const hold = async (code, ms) => {
    await b.key(code, true);
    await b.sleep(ms);
    await b.key(code, false);
  };
  // a shore spot off Nico's street: water ahead (toward the bay), land behind
  await b.eval(`(() => { game.teleport(-1040, null, 5140, 0); return 1; })()`);
  await b.sleep(9000);
  const spot = JSON.parse(
    await b.eval(`(() => { const c = game.city; const P = game.player.position;
      let best = null;
      for (let r = 20; r < 1500 && !best; r += 15) {
        for (let k = 0; k < 24; k++) {
          const an = k / 24 * Math.PI * 2; const x = P.x + Math.cos(an) * r; const z = P.z + Math.sin(an) * r;
          if (c.isWater(x, z)) continue;
          if (!/sand|beach/.test(c.surfaceAt?.(x, z) || '')) continue;
          let wx = 0, wz = 0, n = 0;
          for (let j = 0; j < 16; j++) { const aa = j / 16 * Math.PI * 2;
            if (c.isWater(x + Math.cos(aa) * 12, z + Math.sin(aa) * 12)) { wx += Math.cos(aa); wz += Math.sin(aa); n++; } }
          let open = 0;
          if (n >= 4) { const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l;
            for (let d = 20; d <= 160; d += 20) if (c.isWater(x + wx * d, z + wz * d)) open++; }
          if (open >= 8) { best = { x, z, wx, wz }; break; }
        }
      }
      return JSON.stringify(best); })()`),
  );
  rep.spot = spot;
  console.log('spot', JSON.stringify(spot));
  if (!spot) return;
  const W = (d, s = 0) => ({
    x: spot.x + spot.wx * d - spot.wz * s,
    z: spot.z + spot.wz * d + spot.wx * s,
  });

  if (ONLY.includes('bay')) {
    const R = (rep.scenes.bay = {});
    await b.eval(
      `(() => { game.teleport(${spot.x - spot.wx * 30}, null, ${spot.z - spot.wz * 30}, ${Math.atan2(spot.wx, spot.wz)}); return 1; })()`,
    );
    await b.sleep(6000);
    const f = W(40, 6);
    const r = W(26, -6);
    const s = W(-2, 0);
    await b.eval(`(() => { const G = game.gulls; const SEA = game.city.seaLevel;
      G.spawnFlock(${f.x}, ${f.z}, 8);
      G.placeGroup(${r.x}, ${r.z}, 6, true);
      G.placeGroup(${s.x}, ${s.z}, 5, false);
      for (const bd of G.birds) if (bd.on && bd.mode === 'circle') { bd.cy = SEA + 5 + Math.random() * 7; bd.R = 9 + Math.random() * 9; bd.life = 999; }
      const eye = { x: ${W(16, -4).x}, z: ${W(16, -4).z} };
      game.cameraOverride = (dt, cam) => { cam.position.set(eye.x, SEA + 2.2, eye.z);
        let n = 0, lx = 0, ly = 0, lz = 0;
        for (const bd of G.birds) if (bd.on && bd.mode === 'circle' && Math.hypot(bd.x - eye.x, bd.z - eye.z) < 80) { lx += bd.x; ly += bd.y; lz += bd.z; n++; }
        if (n) cam.lookAt(lx / n, ly / n, lz / n); else cam.lookAt(${f.x}, SEA + 7, ${f.z}); return true; };
      return 1; })()`);
    await b.sleep(5000);
    await shot('bay_01_circling_over_the_bay');
    await b.sleep(2500);
    await shot('bay_02_circling_over_the_bay');
    // closer: the raft and the shore group
    await b.eval(`(() => { const eye = { x: ${W(20, -2).x}, z: ${W(20, -2).z} };
      game.cameraOverride = (dt, cam) => { cam.position.set(eye.x, game.city.seaLevel + 1.3, eye.z);
        cam.lookAt(${r.x}, game.city.seaLevel + 0.1, ${r.z}); return true; }; return 1; })()`);
    await b.sleep(1500);
    await shot('bay_03_raft_on_the_water');
    await b.eval(`(() => { const eye = { x: ${W(3.5, 2.5).x}, z: ${W(3.5, 2.5).z} };
      const gy = game.city.groundHeightAt(${s.x}, ${s.z});
      game.cameraOverride = (dt, cam) => { cam.position.set(eye.x, Math.max(gy, game.city.seaLevel) + 1.1, eye.z);
        cam.lookAt(${s.x}, gy + 0.2, ${s.z}); return true; }; return 1; })()`);
    await b.sleep(1500);
    await shot('bay_04_gulls_on_the_shore');
    R.stats = await stats();
    R.fps = await b.eval('game.perf?.fps ?? null');
  }

  if (ONLY.includes('boat') || ONLY.includes('hit')) {
    // the player's boat, 60 m out, heading along the shore
    const p0 = W(70, -40);
    const head = Math.atan2(-spot.wz, spot.wx);
    await b.eval(`(() => { game.cameraOverride = null;
      window.__boat = game.vehicles.spawnBoat('console', { x: ${p0.x}, z: ${p0.z} }, ${head});
      game.teleport(${p0.x}, null, ${p0.z}, ${head}); return 1; })()`);
    await b.sleep(4000);
    await b.eval('(() => { game.enterVehicle(window.__boat); return 1; })()');
    await b.sleep(2500);
    rep.entered = await b.eval('game.player.state.vehicle === window.__boat');
    // a chase camera, a little to the side and above
    await b.eval(`(() => { game.cameraOverride = (dt, cam) => { const v = window.__boat; const t = v.mesh.position; const h = v.heading;
      const s = window.__camSide ?? 3, d = window.__camDist ?? 8, hg = window.__camH ?? 3;
      cam.position.set(t.x - Math.sin(h) * d + Math.cos(h) * s, t.y + hg, t.z - Math.cos(h) * d - Math.sin(h) * s);
      cam.lookAt(t.x + Math.sin(h) * 8, t.y + 1.5, t.z + Math.cos(h) * 8); return true; }; return 1; })()`);
  }

  if (ONLY.includes('boat')) {
    const R = (rep.scenes.boat = { shots: [] });
    // a raft 70 m ahead on the boat's line, a flock overhead
    await b.eval(`(() => { const v = window.__boat; const t = v.mesh.position; const h = v.heading;
      const rx = t.x + Math.sin(h) * 55, rz = t.z + Math.cos(h) * 55;
      game.gulls.placeGroup(rx, rz, 7, true);
      game.gulls.placeGroup(rx + Math.cos(h) * 3, rz - Math.sin(h) * 3, 5, true);
      return 1; })()`);
    await b.sleep(1200);
    await b.key('KeyW', true);
    for (let i = 0; i < 12; i++) {
      await b.sleep(380);
      await shot(`boat_${String(i + 1).padStart(2, '0')}_through_the_raft`);
    }
    await b.key('KeyW', false);
    R.stats = await stats();
    R.fps = await b.eval('game.perf?.fps ?? null');
    R.birds = await b.eval(
      `JSON.stringify(game.gulls.birds.filter((x) => x.on).map((x) => [x.mode, x.where, +x.x.toFixed(1), +x.y.toFixed(1), +x.z.toFixed(1)]))`,
    );
    await b.sleep(3000);
  }

  if (ONLY.includes('hit')) {
    const R = (rep.scenes.hit = { track: [] });
    await b.eval(
      '(() => { window.__camSide = 3.2; window.__camDist = 7; window.__camH = 2.6; return 1; })()',
    );
    await b.key('KeyW', true);
    await b.sleep(1500);
    await b.key('KeyW', false);
    await b.sleep(1500);
    // a gull coming straight at the bow, a meter over the deck, too late to swerve
    await b.eval(`(() => { const v = window.__boat; const t = v.mesh.position;
      const info = game.gulls.nearBoats.find((n) => n.boat === v);
      const vx = info.vx, vz = info.vz, sp = Math.hypot(vx, vz) || 1;
      // aim at the console 1.0 s from now, coming in from 12 m ahead of it
      const T = 1.0, aimX = t.x + vx * T + (vx / sp) * 2.6, aimZ = t.z + vz * T + (vz / sp) * 2.6, aimY = t.y + 1.0;
      const x = aimX + (vx / sp) * 12, z = aimZ + (vz / sp) * 12;
      const bd = game.gulls.spawnBird(x, aimY, z, (aimX - x) / T, 0, (aimZ - z) / T, 'straight');
      bd.react = 0; bd.glide = 0;
      window.__hitBird = bd; window.__camSide = 3.2; window.__camDist = 7; window.__camH = 2.6; return 1; })()`);
    // follow the boat until the gull is hit, then look at the gull where it goes
    let close = false;
    let after = 0;
    for (let i = 0; i < 40 && after < 9; i++) {
      await b.sleep(close ? 700 : 200);
      const st = await b.eval(
        `(() => { const x = window.__hitBird; return [x.mode, x.where, +x.y.toFixed(2)].join(' '); })()`,
      );
      R.track.push(st);
      if (!close && !st.startsWith('straight')) {
        close = true;
        await b.eval(`(() => { game.cameraOverride = (dt, cam) => { const x = window.__hitBird; const v = window.__boat; const h = v.heading;
          cam.position.set(x.x + Math.sin(h) * 2.6 + Math.cos(h) * 1.6, x.y + 2.4, x.z + Math.cos(h) * 2.6 - Math.sin(h) * 1.6);
          cam.lookAt(x.x, x.y + 0.1, x.z); return true; }; return 1; })()`);
      }
      if (close) {
        after++;
        await shot(
          `hit_${String(after).padStart(2, '0')}_${st.split(' ').slice(0, 2).join('_')}`,
        );
      } else if (i % 2 === 0) {
        await shot(`hit_00_approach_${i}`);
      }
    }
    R.deck = await b.eval(
      `(() => { const x = window.__hitBird; return JSON.stringify({ part: x.deckPart, lx: x.lx, ly: x.ly, lz: x.lz, where: x.where }); })()`,
    );
    R.stats = await stats();
  }
  rep.errors = b.errors.slice(0, 12);
});
console.log(JSON.stringify(rep, null, 1));
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(rep, null, 1));
