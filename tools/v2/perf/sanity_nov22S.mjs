#!/usr/bin/env node
// Headless sanity check for the Nov 22 stall fixes (agent S): boots the game, drives downtown for --secs, prints the
// shader gate / program poller / GPU fence / precompile stats and console errors, and saves a screenshot.
//   node tools/v2/perf/sanity_nov22S.mjs [--port 5200] [--q "&progpoll=0"] [--shot docs/v2/shots/perf_nov22/x.png]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    o[argv[i].slice(2)] =
      argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
await withBrowser({ width: 1280, height: 720, maxSeconds: 400 }, async (b) => {
  await b.goto(`http://127.0.0.1:${o.port || 5200}/?mute${o.q || ''}`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  // --pre "<js>": evaluated once the game runs (debug hooks)
  if (o.pre) {
    await b.eval(o.pre);
  }
  await b.eval(`(() => { game.teleport(407, null, -110); return 1; })()`);
  await b.sleep(15000);
  await b.eval(
    `(() => { const p = game.player.position; const V = p.clone(); V.x += 4; const v = game.vehicles.spawn('sedan', V, 0, { snap: true }); if (v) game.enterVehicle(v); return !!v; })()`,
  );
  await b.key('KeyW', true, 'w');
  await b.sleep(+(o.secs || 15) * 1000);
  await b.key('KeyW', false, 'w');
  await b.sleep(3000);
  const st = await b.eval(
    `JSON.stringify({ gate: game.shaderGate, tex: game.texGate, poll: game.progPoll && { ...game.progPoll.stats, pending: game.progPoll.pending.size }, fence: game.gpuFence?.stats, pre: game.precompile?.stats, fps: game.perf?.fps, tb: game.city?.tileBatch && { preUp: game.city.tileBatch.stats.preUp, preWaitMs: game.city.tileBatch.stats.preWaitMs, uploadQ: game.city.tileBatch.stats.uploadQ?.() }, stream: game.city?.streamer?.stats && { maxStep: game.city.streamer.stats.maxStep, longSteps: game.city.streamer.stats.longSteps }, pos: [Math.round(game.player.position.x), Math.round(game.player.position.z)], ab: game.abTrace && { ...game.abTrace.stats, top: game.abTrace.top(15) } })`,
  );
  console.log(st);
  if (o.shot) {
    await b.screenshot(o.shot);
  }
  console.log('console errors', b.errors.length, b.errors.slice(0, 5));
});
