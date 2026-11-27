// Cost probe for the military response: Humvee spawn (build + first frames) and soldier figures.
//   perl -e 'alarm shift; exec @ARGV' 900 node src/gameplay/police/tests/milcost.mjs
import { withBrowser, startGame } from '../../../../tools/v2/browser.mjs';

await withBrowser({ width: 1280, height: 720, maxSeconds: 300 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await startGame(b, 150);
  await b.eval(
    `(async () => { await game.dev.teleportTo(407, -110); return 1; })()`,
    60000,
  );
  await b.sleep(5000);
  const r = await b.eval(
    `(async () => {
    const out = {};
    const frames = async (n) => { const a = []; let l = performance.now(); for (let i = 0; i < n; i++) { await new Promise(r => requestAnimationFrame(r)); const t = performance.now(); a.push(Math.round(t - l)); l = t; } return a; };
    out.idle = await frames(20);
    game.wanted.set(4, game.player.position, { visual: false }); const M = game.police.military; M.warm();
    for (let i = 0; i < 100 && !M.ready(); i++) await new Promise(r => setTimeout(r, 200));
    out.ready = M.ready();
    await new Promise(r => setTimeout(r, 6000));
    out.warm = M.stats;
    const p = game.player.position; const C = game.gameplay.G.city;
    const rp = C.roadPoint(p, 30, 60);
    let t0 = performance.now();
    const v = game.police.spawnPoliceCar(rp.position, rp.heading, true, 'military');
    out.spawnMs = Math.round(performance.now() - t0);
    out.after = await frames(10);
    t0 = performance.now();
    const v2 = game.police.spawnPoliceCar(rp.position.clone().add({ x: 8, y: 0, z: 0 }), rp.heading, true, 'military');
    out.spawn2Ms = Math.round(performance.now() - t0);
    out.after2 = await frames(10);
    const cops = [];
    for (let i = 0; i < 4; i++) { t0 = performance.now(); const u = game.police.spawnCop(p.clone().add({ x: 4 + i, y: 0, z: 4 }), 0, null, { military: true }); cops.push([Math.round(performance.now() - t0), !!u?.military]); }
    out.cops = cops;
    out.afterCops = await frames(10);
    return JSON.stringify(out);
  })()`,
    120000,
  );
  console.log(r);
  console.log('errors', [...new Set(b.errors)].slice(0, 5));
  console.log(
    'logs',
    b.logs.filter((l) => /cars\]|military|humvee/i.test(l)).slice(0, 10),
  );
});
