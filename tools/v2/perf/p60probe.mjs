#!/usr/bin/env node
// 60 FPS mode probe (Nov 22): loads the game with the given query, reports the preset and the perf60 knobs as applied,
// a short headless drive's draw counts per segment place, and console errors.
//   node tools/v2/perf/p60probe.mjs [--port 5281] [--q "&benchpreset=high"]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const next = argv[i + 1];
    o[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : true;
  }
}
const port = o.port || 5281;

await withBrowser({ width: 1280, height: 720, maxSeconds: 300 }, async (b) => {
  await b.goto(`http://127.0.0.1:${port}/?mute${o.q || ''}`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.sleep(4000);
  const state = await b.eval(`(() => ({
    preset: game.quality?.name,
    reason: game.quality?.stats?.reason,
    perf60: game.perf60 && { on: game.perf60.on, tiles: game.perf60.tiles, lod: game.perf60.lod },
    radii: game.city?.streamer?.radii?.(),
    lodBias: game.lodBias && { on: game.lodBias.on, k: game.lodBias.k },
    dc: game.detailCull && { mainPx: game.detailCull.mainPx, shadowPx: game.detailCull.shadowPx, far: game.detailCull.shadowFar },
    tune: game.env?.shadowTune,
    traffic: game.vehicles?.trafficDebug && { scale: game.vehicles.trafficDebug.scale, simR: game.vehicles.trafficDebug.simR },
    crowd: game.people?.crowd?.cfg?.target,
    shadowR: game.env?.sun?.shadow?.camera?.right,
    gfx: game.settings?.gfxPreset,
  }))()`);
  console.log(JSON.stringify(state));
  for (const [name, x, z] of [
    ['downtown', 407, -110],
    ['keys', -836, 5272],
  ]) {
    await b.eval(
      `(() => { game.timeExternal = true; game.timeOfDay = 14; game.teleport(${x}, undefined, ${z}, 0); return 1; })()`,
    );
    await b.sleep(20000);
    const r = await b.eval(`(() => {
      const i = game.renderer.info.render;
      const t = game.city.streamer.tiles;
      let near = 0;
      for (const v of t.values()) if (v.near) near++;
      return { calls: i.calls, tris: i.triangles, nearTiles: near, cars: game.vehicles?.list?.length };
    })()`);
    console.log(name, JSON.stringify(r));
  }
  console.log('errors', b.errors.length, JSON.stringify(b.errors.slice(0, 6)));
});
