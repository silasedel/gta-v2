#!/usr/bin/env node
// CPU profile (60 fps pass, Nov 21): 8 s of a drive or stand at a place, self time and total time by function (dev
// server, unminified). Also the sampled allocations (garbage included) by function.
//   node tools/v2/perf/cpuprof_nov21.mjs [--at 407,-110] [--drive] [--q ...] [--out name]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++)
  if (argv[i].startsWith('--'))
    o[argv[i].slice(2)] =
      argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
const [X, Z] = String(o.at || '407,-110')
  .split(',')
  .map(Number);
await withBrowser({ width: 1280, height: 720, maxSeconds: 600 }, async (b) => {
  await b.goto('http://127.0.0.1:' + (o.port || 5200) + '/?mute' + (o.q || ''));
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(`(() => { game.teleport(${X}, null, ${Z}); return 1; })()`);
  await b.sleep(25000);
  if (o.drive) {
    await b.eval(
      `(() => { const p = game.player.position; const V = p.clone(); V.x += 4; const v = game.vehicles.spawn('sedan', V, 0, { snap: true }); if (v) game.enterVehicle(v); return !!v; })()`,
    );
    await b.key('KeyW', true, 'w');
    await b.sleep(2000);
  }
  if (o.wanted) {
    await b.eval(
      `(game.wanted.set(${+o.wanted}, game.player.position, { visual: true }), 1)`,
    );
    await b.sleep(4000);
  }
  await b.send('Profiler.enable');
  await b.send('Profiler.setSamplingInterval', { interval: 200 });
  await b.send('HeapProfiler.enable');
  await b.send('HeapProfiler.startSampling', {
    samplingInterval: 32768,
    includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true,
  });
  await b.send('Profiler.start');
  const f0 = await b.eval('game.perf?.frames || 0');
  await b.sleep(8000);
  const { profile } = (await b.send('Profiler.stop')).result;
  const heap = (await b.send('HeapProfiler.getSamplingProfile')).result.profile;
  await b.send('HeapProfiler.stopSampling');
  // self and total time by function
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const dt = profile.timeDeltas;
  const selfT = new Map();
  for (let i = 0; i < profile.samples.length; i++)
    selfT.set(
      profile.samples[i],
      (selfT.get(profile.samples[i]) || 0) + (dt[i] || 0),
    );
  const parent = new Map();
  for (const n of profile.nodes)
    for (const c of n.children || []) parent.set(c, n.id);
  const key = (n) =>
    `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url
      .replace(/^.*\/src\//, 'src/')
      .replace(/^.*node_modules\//, 'nm/')
      .replace(/\?.*$/, '')}:${n.callFrame.lineNumber + 1}`;
  const self = {},
    total = {};
  for (const [id, t] of selfT) {
    const n = byId.get(id);
    self[key(n)] = (self[key(n)] || 0) + t;
    const seen = new Set();
    for (let p = id; p != null; p = parent.get(p)) {
      const k = key(byId.get(p));
      if (seen.has(k)) continue;
      seen.add(k);
      total[k] = (total[k] || 0) + t;
    }
  }
  const all = profile.endTime - profile.startTime;
  const top = (m, n) =>
    Object.entries(m)
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(
        ([k, v]) =>
          `${(v / 1000).toFixed(0)}ms ${((100 * v) / all).toFixed(1)}% ${k}`,
      );
  // allocations by function (self)
  const alloc = {};
  (function walk(n) {
    const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url
      .replace(/^.*\/src\//, 'src/')
      .replace(/^.*node_modules\//, 'nm/')
      .replace(/\?.*$/, '')}:${n.callFrame.lineNumber + 1}`;
    alloc[k] = (alloc[k] || 0) + (n.selfSize || 0);
    for (const c of n.children || []) walk(c);
  })(heap.head);
  // --trace fnA,fnB: the call paths (6 frames up) that spend time in these functions
  const paths = {};
  if (o.trace) {
    const want = String(o.trace).split(',');
    for (const [id, t] of selfT) {
      for (let p = id; p != null; p = parent.get(p)) {
        const n = byId.get(p);
        if (!want.includes(n.callFrame.functionName)) continue;
        const chain = [];
        for (let q = p, k = 0; q != null && k < 7; q = parent.get(q), k++)
          chain.push(key(byId.get(q)));
        const ck = chain.join(' < ');
        paths[ck] = (paths[ck] || 0) + t;
        break;
      }
    }
  }
  const frames = (await b.eval('game.perf?.frames || 0')) - f0;
  const out = {
    at: [X, Z],
    drive: !!o.drive,
    ms: Math.round(all / 1000),
    self: top(self, 60),
    total: top(total, +(o.top || 45)),
    paths: Object.entries(paths)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([k, v]) => `${(v / 1000).toFixed(0)}ms ${k}`),
    // sampled allocations over the profile, garbage included: MB per second of wall time
    allocMBps: +(
      Object.values(alloc).reduce((a, b) => a + b, 0) /
      1048576 /
      (all / 1e6)
    ).toFixed(2),
    allocMB: Object.entries(alloc)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(([k, v]) => `${(v / 1048576).toFixed(0)}MB ${k}`),
  };
  fs.writeFileSync(
    `docs/v2/reports/cpuprof-${o.out || 'run'}.json`,
    JSON.stringify(out, null, 1),
  );
  console.log(JSON.stringify(out, null, 1));
});
