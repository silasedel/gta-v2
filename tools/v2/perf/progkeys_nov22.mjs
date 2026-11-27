// Program look-ups per frame (60 fps pass, Nov 22): three.js recomputes a material's program parameters and cache key
// (getParameters + getProgramCacheKey, string building) whenever it decides the material may need another program.
// This counts those look-ups per frame (Material.customProgramCacheKey is called once per look-up) and why, by material.
//   node tools/v2/perf/progkeys_nov22.mjs [--port 5200] [--drive]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const next = argv[i + 1];
    o[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : true;
  }
}
const port = o.port || 5200;
await withBrowser({ width: 1280, height: 720, maxSeconds: 400 }, async (b) => {
  await b.goto(`http://127.0.0.1:${port}/?mute${o.q || ''}`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(
    `(() => { game.timeExternal = true; game.timeOfDay = 14; game.teleport(407, null, -110); return 1; })()`,
  );
  await b.sleep(25000);
  if (o.drive) {
    await b.eval(
      `(() => { const p = game.player.position; const V = p.clone(); V.x += 4; const v = game.vehicles.spawn('sedan', V, 0, { snap: true }); if (v) game.enterVehicle(v); return !!v; })()`,
    );
    await b.key('KeyW', true, 'w');
    await b.sleep(3000);
  }
  const res = await b.eval(`(async () => {
    let P = null;
    game.scene.traverse((m) => { if (!P && m.material && !Array.isArray(m.material)) P = Object.getPrototypeOf(m.material); });
    while (P && !Object.prototype.hasOwnProperty.call(P, 'customProgramCacheKey')) P = Object.getPrototypeOf(P);
    const orig = P.customProgramCacheKey;
    const by = new Map();
    let n = 0;
    const r = game.renderer;
    P.customProgramCacheKey = function () {
      n++;
      const tgt = r.getRenderTarget();
      const k = (this.name || this.type) + ' | ' + (tgt ? 'rt' : 'screen');
      by.set(k, (by.get(k) || 0) + 1);
      return orig.call(this);
    };
    let frames = 0;
    await new Promise((res) => { const f = () => { frames++; if (frames >= 60) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    P.customProgramCacheKey = orig;
    return JSON.stringify({ frames, perFrame: +(n / frames).toFixed(1), top: [...by].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => [k, +(v / frames).toFixed(1)]) });
  })()`);
  console.log(res);
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 5));
});
