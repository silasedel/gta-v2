#!/usr/bin/env node
// Loose seats cost check (Nov 22): Café Colada from a fixed camera, ?looseseats=0 vs on, one browser session (run twice, once with --onfirst)
//: draw calls and mean / p95 frame time over 4 s.
//   node tools/v2/npcs/looseseat-perf.mjs [--port 5293]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const PORT = process.argv.includes('--port')
  ? process.argv[process.argv.indexOf('--port') + 1]
  : 5293;
await withBrowser({ width: 800, height: 600, maxSeconds: 290 }, async (b) => {
  for (const q of process.argv.includes('--onfirst')
    ? ['', '&looseseats=0']
    : ['&looseseats=0', '']) {
    await b.goto(`http://127.0.0.1:${PORT}/?mute=1${q}`);
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      200,
    );
    await startGame(b);
    await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 13;
      const s = game.interiors.list.find((x) => x.name === 'Café Colada' && !/robbery/.test(x.venue?.kind || '')); window.__s = s;
      game.teleport(s.center.x, s.baseY + 0.05, s.center.z, 0);
      game.cameraOverride = (dt, cam) => { cam.position.set(s.center.x, s.baseY + 2.0, s.center.z); cam.lookAt(s.center.x + 3, s.baseY + 0.5, s.center.z + 3); return true; }; return 1; })()`);
    await b.sleep(16000);
    const r =
      await b.eval(`(async () => { const dts = []; let last = performance.now(); const calls = [];
      await new Promise((res) => { const f = () => { const t = performance.now(); dts.push(t - last); last = t; calls.push(game.renderer.info.render.calls);
        if (dts.length < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      dts.shift(); dts.sort((a, c) => a - c); const mean = dts.reduce((a, c) => a + c, 0) / dts.length;
      return { draws: Math.round(calls.reduce((a, c) => a + c, 0) / calls.length), ms: mean.toFixed(1), p95: dts[Math.floor(dts.length * 0.95)].toFixed(1), loose: __s.built?.loose?.length || 0 }; })()`);
    console.log(q || '&looseseats=1', JSON.stringify(r));
  }
  console.log('errors', b.errors.length, b.errors.slice(0, 3));
});
