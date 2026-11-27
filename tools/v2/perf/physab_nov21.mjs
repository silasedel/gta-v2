#!/usr/bin/env node
// Physics A/B (60 fps pass, Nov 21): world.step() ms at Brickell / downtown under a few settings, same page.
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const STEP = `(async (label) => {
  const w = game.world; if (!w.__st) { const s0 = w.step.bind(w); w.__st = []; w.step = function () { const t = performance.now(); const r = s0(...arguments); w.__st.push(performance.now() - t); return r; }; }
  w.__st.length = 0;
  await new Promise((r) => setTimeout(r, 6000));
  const a = w.__st.slice().sort((x, y) => x - y);
  const sum = a.reduce((x, y) => x + y, 0);
  return label + ' steps ' + a.length + ' avg ' + (sum / a.length).toFixed(2) + ' p50 ' + a[a.length >> 1].toFixed(2) + ' p95 ' + a[Math.floor(a.length * 0.95)].toFixed(2) + ' fps ' + Math.round(game.perf?.fps || 0);
})`;
await withBrowser({ width: 1280, height: 720, maxSeconds: 700 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  for (const [name, x, z] of [['brickell', 0, 1760], ['downtown', 407, -110]]) {
    await b.eval(`(() => { game.teleport(${x}, null, ${z}); return 1; })()`);
    await b.sleep(25000);
    console.log(await b.eval(`${STEP}('${name} base')`));
    console.log(await b.eval(`(() => { const ip = game.world.integrationParameters; return JSON.stringify({ it: ip.numSolverIterations, fr: ip.numAdditionalFrictionIterations, ccd: ip.maxCcdSubsteps, pg: ip.numInternalPgsIterations }); })()`));
    // what kinematic bodies are: user data / collider counts
    console.log(await b.eval(`(() => { const R = game.RAPIER, out = {}; game.world.bodies.forEach((rb) => { const t = rb.bodyType(); if (t === R.RigidBodyType.Fixed) return; const k = (t === R.RigidBodyType.Dynamic ? 'dyn' : 'kin') + ':' + rb.numColliders() + (rb.isSleeping() ? 's' : ''); out[k] = (out[k] || 0) + 1; }); let fixedCols = 0, fixedBig = 0; game.world.bodies.forEach((rb) => { if (rb.bodyType() === R.RigidBodyType.Fixed) { fixedCols += rb.numColliders(); if (rb.numColliders() > 50) fixedBig++; } }); out.fixedCols = fixedCols; out.fixedBig = fixedBig; return JSON.stringify(out); })()`));
    console.log(await b.eval(`(() => { const ip = game.world.integrationParameters; ip.numSolverIterations = 2; return 1; })()`), await b.eval(`${STEP}('${name} iter2')`));
    await b.eval(`(() => { game.world.integrationParameters.numSolverIterations = 4; return 1; })()`);
    // peds and traffic frozen (what do they cost?)
    console.log(await b.eval(`(() => { game.__pedsOff = game.peds?.enabled; try { game.peds.enabled = false; } catch (e) {} return 1; })()`), await b.eval(`${STEP}('${name} pedsOff?')`));
  }
});
