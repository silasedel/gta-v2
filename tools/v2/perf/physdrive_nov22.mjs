// Physics while driving downtown (60 fps pass, Nov 22): Rapier's own step breakdown, awake dynamic bodies and step spikes
// over a 12 s drive.   node tools/v2/perf/physdrive_nov22.mjs [--port 5200] [--q "&foo=0"] [--wanted 3]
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
  await b.goto(`http://127.0.0.1:${port}/?mute&stepprof=1${o.q || ''}`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(`(() => { game.teleport(407, null, -110); return 1; })()`);
  await b.sleep(25000);
  await b.eval(
    `(() => { const p = game.player.position; const V = p.clone(); V.x += 4; const v = game.vehicles.spawn('sedan', V, 0, { snap: true }); if (v) game.enterVehicle(v); return !!v; })()`,
  );
  if (o.wanted)
    await b.eval(
      `(game.wanted.set(${+o.wanted}, game.player.position, { visual: true }), 1)`,
    );
  await b.key('KeyW', true, 'w');
  await b.sleep(2000);
  const res = await b.eval(
    `(async () => {
    const w = game.world, R = game.RAPIER;
    const keys = ['timingStep','timingBroadPhase','timingNarrowPhase','timingSolver','timingCcd','timingIslandConstruction','timingUserChanges'];
    const sum = {}; let n = 0; let maxStep = 0; const awake = [];
    const t0 = performance.now();
    await new Promise((res) => { (function f() {
      for (const k of keys) { const v = w[k]?.(); if (v != null) sum[k] = (sum[k] || 0) + v; }
      const st = w.timingStep?.() || 0; if (st > maxStep) maxStep = st;
      n++;
      if (n % 30 === 0) { let a = 0, d = 0, k = 0; w.bodies.forEach((rb) => { const t = rb.bodyType(); if (t === R.RigidBodyType.Dynamic) { d++; if (!rb.isSleeping()) a++; } else if (t !== R.RigidBodyType.Fixed) k++; }); awake.push(a + '/' + d + ' k' + k + ' c' + w.colliders.len()); }
      if (performance.now() - t0 > 12000) res(); else requestAnimationFrame(f); })(); });
    for (const k in sum) sum[k] = +(sum[k] / n).toFixed(2);
    const sg = game.sceneQueryGuard || {};
    return JSON.stringify({ frames: n, perFrameMs: sum, maxStep: +maxStep.toFixed(1), awake, spikes: (sg.spikes || []).slice(-6) });
  })()`,
    60000,
  );
  console.log(res);
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 5));
});
