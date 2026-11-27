#!/usr/bin/env node
// Boat float / hull mask / spray + wake check (Nov 22). One short headless drive in open bay water with the game's own
// chase camera: full throttle, a hard turn, a look at the wake from the side. Prints a JSON report (speed, trim, lean,
// frame-to-frame jitter of roll / pitch / heave, swell state, console errors) and writes chase-camera shots.
//   node tools/v2/water/boatfx.mjs --port 5263 --boat console --tag after [--q "hullmask=0"]
import fs from 'node:fs';
import { withBrowser, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const o = {};
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) {
    const k = args[i].slice(2);
    const next = args[i + 1];
    o[k] = next && !next.startsWith('--') ? args[++i] : true;
  }
}
const PORT = o.port || 5263;
const BOAT = o.boat || 'console';
const TAG = o.tag || 'after';
const Q = o.q || '';
const OUT = 'docs/v2/shots/boatfx_nov22';
fs.mkdirSync(OUT, { recursive: true });
const SPOT = JSON.parse(
  fs.readFileSync('tools/v2/water/spots.json', 'utf8'),
).speedboat;

const rep = { boat: BOAT, tag: TAG, q: Q, samples: [], shots: [] };
await withBrowser({ width: 1280, height: 720, maxSeconds: 230 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute&${Q}`);
  await startGame(b);
  await b.eval(
    '(() => { game.timeOfDay = 10.5; game.timeExternal = true; return 1; })()',
  );
  const shot = async (name) => {
    const f = `${OUT}/${BOAT}_${TAG}_${name}.jpg`;
    await b.screenshot(f, { format: 'jpeg', quality: 88 });
    rep.shots.push(f);
  };
  // a 4 Hz sampler inside the page (roll / pitch / heave of the hull, render-frame based)
  const startSampler = () =>
    b.eval(`(() => { window.__bs = []; const s = () => { const v = game.player.state.vehicle; if (v) { const t = v.body.translation();
        window.__bs.push({ t: performance.now(), y: t.y, lean: v.lean || 0, trim: v.trim || 0, kmh: v.speedKmh || 0 }); }
        if (window.__bs.length < 4000) requestAnimationFrame(s); }; requestAnimationFrame(s); return 1; })()`);
  await b.eval(
    `(async () => { const P = game.player; const x = ${SPOT.x}, z = ${SPOT.z}; P.body.setTranslation({ x, y: game.city.seaLevel + 1.2, z }, true); P.position.set(x, game.city.seaLevel + 1.2, z);
        for (let i = 0; i < 60; i++) { if (!game.city.collidersReadyAt || game.city.collidersReadyAt(x, z)) break; await new Promise((r) => setTimeout(r, 250)); } return 1; })()`,
  );
  await b.sleep(3000);
  await b.eval(
    `(() => { window.__boat = game.vehicles.spawnBoat('${BOAT}', { x: ${SPOT.x + 12}, z: ${SPOT.z} }, ${SPOT.h + 1.2}); return 1; })()`,
  );
  await b.sleep(3500);
  // the hull at rest before anyone boards (pitch / roll in degrees, height above the sea)
  rep.rest = await b.eval(
    '(() => { const v = window.__boat; const t = v.body.translation(); const r = v.body.rotation(); const q = new v.mesh.quaternion.constructor(r.x, r.y, r.z, r.w); const f = new v.mesh.position.constructor(0, 0, 1).applyQuaternion(q); const s = new v.mesh.position.constructor(1, 0, 0).applyQuaternion(q); return JSON.stringify({ pitch: +(Math.asin(f.y) * 57.3).toFixed(1), roll: +(Math.asin(s.y) * 57.3).toFixed(1), y: +(t.y - game.city.seaLevel).toFixed(3) }); })()',
  );
  await b.eval('(() => { game.enterVehicle(window.__boat); return 1; })()');
  await b.sleep(2000);
  rep.entered = await b.eval('game.player.state.vehicle === window.__boat');
  rep.mask = await b.eval(
    '(() => { let n = 0; window.__boat.mesh.traverse((x) => { if (x.name === "hullWaterMask") n++; }); return n; })()',
  );
  await shot('0_idle');
  await startSampler();
  await b.sleep(1500);
  rep.idle = JSON.parse(
    await b.eval(
      'JSON.stringify(window.__bs.slice(-3).map((s) => ({ lean: +(s.lean * 57.3).toFixed(1), trim: +(s.trim * 57.3).toFixed(1), y: +s.y.toFixed(3) })))',
    ),
  );
  await b.key('KeyW', true);
  await b.sleep(3000);
  await shot('1_accel');
  await b.sleep(4000);
  await shot('2_top');
  await b.key('KeyD', true);
  await b.sleep(1300);
  await shot('3_turn');
  await b.sleep(1500);
  await shot('4_turn2');
  await b.key('KeyD', false);
  await b.sleep(1500);
  await b.eval(`(() => { game.cameraOverride = (dt, cam) => { const v = window.__boat; const t = v.body.translation(); const h = v.heading;
      cam.position.set(t.x - Math.sin(h) * 16 + Math.cos(h) * 9, t.y + 6.5, t.z - Math.cos(h) * 16 - Math.sin(h) * 9); cam.lookAt(t.x - Math.sin(h) * 6, t.y, t.z - Math.cos(h) * 6); return true; }; return 1; })()`);
  await b.sleep(600);
  await shot('5_wake');
  await b.key('KeyW', false);
  await b.eval('(() => { game.cameraOverride = null; return 1; })()');
  await b.sleep(2500);
  await shot('6_coast');
  const S = JSON.parse(await b.eval('JSON.stringify(window.__bs)'));
  // jitter: mean |second difference| per frame (smooth motion ~0; a fighting spring shows as a high value)
  const jit = (k, scale) => {
    let s = 0;
    for (let i = 2; i < S.length; i++)
      s += Math.abs(S[i][k] - 2 * S[i - 1][k] + S[i - 2][k]);
    return +((s / Math.max(1, S.length - 2)) * scale).toFixed(4);
  };
  rep.frames = S.length;
  rep.jitter = {
    leanDeg: jit('lean', 57.3),
    trimDeg: jit('trim', 57.3),
    heaveCm: jit('y', 100),
  };
  for (let i = 0; i < S.length; i += Math.max(1, Math.floor(S.length / 14)))
    rep.samples.push({
      kmh: +S[i].kmh.toFixed(0),
      lean: +(S[i].lean * 57.3).toFixed(1),
      trim: +(S[i].trim * 57.3).toFixed(1),
      y: +S[i].y.toFixed(2),
    });
  rep.swell = await b.eval(
    'JSON.stringify({ on: !!game.waves?.shaderOn, sea: +(game.waves?.sea || 0).toFixed(2), fps: game.perf?.fps ?? null })',
  );
  rep.errors = b.errors.slice(0, 10);
});
console.log(JSON.stringify(rep, null, 1));
