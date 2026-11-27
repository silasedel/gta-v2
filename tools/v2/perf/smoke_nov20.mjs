#!/usr/bin/env node
// Perf smoke test (Nov 20): boots the game in the test browser, teleports to a few places and prints the streamer,
// tile-batch (memory pass: dropped LOD originals), renderer memory, JS heap and audio-gate numbers, plus console errors.
//   node tools/v2/perf/smoke_nov20.mjs [--q "&foo=1"] [--wait 25]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    o[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const WAIT = +(o.wait || 25) * 1000;
const STOPS = [
  ['downtown', 407, -110],
  ['beach', 2745, -660],
  ['keylargo', -1155, 5500],
  ['downtown2', 407, -110],
];

const SAMPLE = `(() => {
  const st = game.city?.streamer?.stats || {};
  const tb = game.city?.tileBatch?.stats || null;
  const ri = game.renderer.info;
  return JSON.stringify({
    heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
    geo: ri.memory.geometries,
    tex: ri.memory.textures,
    queued: st.queued,
    maxStep: st.maxStep,
    longSteps: st.longSteps,
    near: st.near,
    mid: st.mid,
    far: st.far,
    dropped: tb && tb.dropped,
    batches: tb && tb.batches,
    fps: Math.round(game.perf?.fps || 0),
    gate: window.__psAudioGateStats || null,
    janitor: game.texJanitor ? { ...game.texJanitor, ages: game.texJanitor.ages?.() } : null,
    veg: game.vegGround?.stats ? Math.round(game.vegGround.stats.msMax) : null,
  });
})()`;

await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute' + (o.q || ''));
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 600);
  await startGame(b);
  for (const [name, x, z] of STOPS) {
    await b.eval(`(game.teleport(${x}, undefined, ${z}), 1)`);
    await b.sleep(WAIT);
    // V8 heap and ArrayBuffer backing stores after a full GC (MB)
    await b.send('HeapProfiler.collectGarbage').catch(() => 0);
    const hu = (await b.send('Runtime.getHeapUsage').catch(() => null))?.result;
    const mem = hu
      ? ` v8MB ${Math.round(hu.usedSize / 1048576)} abMB ${Math.round(hu.backingStorageSize / 1048576)}`
      : '';
    console.log(name + mem, await b.eval(SAMPLE));
    // --shot: a screenshot per stop (docs/v2/shots/perf/smoke_<stop>.png), e.g. to check re-uploaded textures
    if (o.shot) await b.screenshot(`docs/v2/shots/perf/smoke_${name}.png`);
  }
  const errs = b.errors.filter((e) => !e.startsWith('LOG '));
  console.log('errors', errs.length, errs.slice(0, 12));
});
