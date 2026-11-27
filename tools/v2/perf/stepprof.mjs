#!/usr/bin/env node
// Rapier step spikes (Nov 20): records every world.step() over --ms with Rapier's own profiler breakdown and what changed
// since the previous step (colliders / bodies created and removed, awake dynamic bodies), while the camera hops between
// downtown spots (streaming colliders in and out like a fast drive).
//   node tools/v2/perf/stepprof.mjs [--ms 25] [--secs 60] [--q "&foo=1"]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    o[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const MS = +(o.ms || 25);
const SECS = +(o.secs || 60);

const INSTALL = `(() => {
  const w = game.world;
  const S = (window.__stepProf = { n: 0, sum: 0, spikes: [], c: { cc: 0, rc: 0, cb: 0, rb: 0 } });
  for (const [name, k] of [['createCollider', 'cc'], ['removeCollider', 'rc'], ['createRigidBody', 'cb'], ['removeRigidBody', 'rb']]) {
    const f = w[name];
    w[name] = function (...a) { S.c[k]++; return f.apply(this, a); };
  }
  const keys = ['timingStep', 'timingCollisionDetection', 'timingBroadPhase', 'timingNarrowPhase', 'timingSolver', 'timingCcd', 'timingIslandConstruction', 'timingUserChanges'];
  w.profilerEnabled = true;
  const step = w.step;
  w.step = function (...a) {
    const t0 = performance.now();
    const r = step.apply(this, a);
    const ms = performance.now() - t0;
    S.n++;
    S.sum += ms;
    if (ms > ${MS}) {
      const t = {};
      for (const k of keys) if (typeof w[k] === 'function') t[k.replace('timing', '')] = +w[k]().toFixed(1);
      let dyn = 0, awake = 0;
      w.bodies.forEach((b) => { if (b.isDynamic()) { dyn++; if (!b.isSleeping()) awake++; } });
      S.spikes.push({ ms: +ms.toFixed(1), t, ...S.c, dyn, awake, cols: w.colliders.len(), bodies: w.bodies.len() });
    }
    S.c = { cc: 0, rc: 0, cb: 0, rb: 0 };
    return r;
  };
  return 1;
})()`;

await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute' + (o.q || ''));
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 600);
  await startGame(b);
  await b.eval(INSTALL);
  const spots = [
    [407, -110],
    [600, -400],
    [300, 300],
    [0, 1760],
    [407, -110],
    [800, -900],
  ];
  const per = (SECS * 1000) / spots.length;
  for (const [x, z] of spots) {
    await b.eval(`(game.teleport(${x}, undefined, ${z}), 1)`);
    await b.sleep(per);
  }
  const r = JSON.parse(await b.eval('JSON.stringify(window.__stepProf)'));
  console.log(
    'steps',
    r.n,
    'avg ms',
    (r.sum / r.n).toFixed(2),
    'spikes >',
    MS,
    'ms:',
    r.spikes.length,
  );
  for (const s of r.spikes.sort((a, b) => b.ms - a.ms).slice(0, 25))
    console.log(JSON.stringify(s));
});
