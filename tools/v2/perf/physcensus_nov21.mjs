#!/usr/bin/env node
// Physics census (60 fps pass, Nov 21): at a few places, what Rapier steps every frame: bodies by type and sleep state,
// colliders by shape, active contact pairs, and Rapier's own step breakdown (?stepprof=1).
//   node tools/v2/perf/physcensus_nov21.mjs [--q "&foo=1"]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++)
  if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
const STOPS = [['downtown', 407, -110], ['brickell', 0, 1760]];
const CENSUS = `(async () => {
  const w = game.world, R = game.RAPIER;
  const b = { dyn: 0, dynAwake: 0, kin: 0, fixed: 0, ccd: 0 }, byTag = {};
  w.bodies.forEach((rb) => {
    const t = rb.bodyType();
    if (t === R.RigidBodyType.Dynamic) { b.dyn++; if (!rb.isSleeping()) b.dynAwake++; if (rb.isCcdEnabled?.()) b.ccd++; }
    else if (t === R.RigidBodyType.Fixed) b.fixed++; else b.kin++;
  });
  const shapes = {}; let sensors = 0, onFixed = 0;
  w.colliders.forEach((c) => { const k = c.shapeType(); shapes[k] = (shapes[k] || 0) + 1; if (c.isSensor()) sensors++; });
  // Rapier step profile over 60 frames
  const prof = {}; let n = 0;
  await new Promise((res) => { (function f() { if (w.profilerEnabled) { for (const k of ['timingStep','timingBroadPhase','timingNarrowPhase','timingSolver','timingCcd','timingIslandConstruction','timingUserChanges']) { const v = w[k]?.(); if (v != null) prof[k] = (prof[k] || 0) + v; } } if (++n < 60) requestAnimationFrame(f); else res(); })(); });
  for (const k in prof) prof[k] = +(prof[k] / 60).toFixed(2);
  const ShapeName = Object.fromEntries(Object.entries(R.ShapeType).filter(([k, v]) => typeof v === 'number').map(([k, v]) => [v, k]));
  return JSON.stringify({ bodies: b, colliders: w.colliders.len(), sensors, shapes: Object.fromEntries(Object.entries(shapes).map(([k, v]) => [ShapeName[k] || k, v])), prof, cars: game.vehicles?.list?.length, peds: game.peds?.list?.length ?? game.peds?.count, sq: game.sceneQueryGuard && { runs: game.sceneQueryGuard.runs, skipped: game.sceneQueryGuard.skipped } });
})()`;
await withBrowser({ width: 1280, height: 720, maxSeconds: 600 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute&stepprof=1' + (o.q || ''));
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  for (const [name, x, z] of STOPS) {
    await b.eval(`(() => { game.teleport(${x}, null, ${z}); return 1; })()`);
    await b.sleep(25000);
    console.log(name, await b.eval(CENSUS));
  }
  if (b.errors.length) console.log('errors', b.errors.slice(0, 5));
});
