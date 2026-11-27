#!/usr/bin/env node
// Long streaming steps, attributed (Nov 20). Teleports to a spot, CPU-profiles the arrival, and looks only at the
// samples inside long uninterrupted runs of streamer work (runJobs, > --min ms, usually one generator step that could not
// yield): per run its length and the functions (inclusive) that filled it, deepest tilebuild frames first.
//   node tools/v2/perf/longstep.mjs [--at 100,-100] [--secs 30] [--min 150]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    o[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const [AX, AZ] = String(o.at || '100,-100')
  .split(',')
  .map(Number);
const SECS = +(o.secs || 30);
const MIN = +(o.min || 150);

function analyze(prof) {
  const byId = new Map();
  for (const n of prof.nodes) byId.set(n.id, n);
  const parent = new Map();
  for (const n of prof.nodes)
    for (const c of n.children || []) parent.set(c, n.id);
  const stackOf = (id) => {
    const s = [];
    for (let x = id; x !== undefined; x = parent.get(x)) {
      const f = byId.get(x).callFrame;
      s.push(
        `${f.functionName || '(anon)'} ${String(f.url).split('/').pop()}:${f.lineNumber + 1}`,
      );
    }
    return s;
  };
  const cache = new Map();
  const runs = [];
  let cur = null;
  for (let i = 0; i < prof.samples.length; i++) {
    const id = prof.samples[i];
    const dt = (prof.timeDeltas[i + 1] ?? prof.timeDeltas[i]) / 1000;
    let st = cache.get(id);
    if (!st) cache.set(id, (st = stackOf(id)));
    const inJobs = st.some((f) => f.startsWith('runJobs '));
    if (inJobs) {
      if (!cur) runs.push((cur = { ms: 0, inc: new Map() }));
      cur.ms += dt;
      for (const f of new Set(st)) cur.inc.set(f, (cur.inc.get(f) || 0) + dt);
    } else if (cur && /^\((garbage collector|program)\)/.test(st[0])) {
      // a GC or engine sample inside the step: part of the same stall
      cur.ms += dt;
      cur.inc.set(st[0], (cur.inc.get(st[0]) || 0) + dt);
    } else cur = null;
  }
  return runs
    .filter((r) => r.ms > MIN)
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 6)
    .map((r) => ({
      ms: Math.round(r.ms),
      top: [...r.inc]
        .filter(
          ([f]) =>
            !/runJobs|update stream|update city|\(root\)|frame main|pump perf|batched /.test(
              f,
            ),
        )
        .sort((a, b) => b[1] - a[1])
        .slice(0, 16)
        .map(([f, ms]) => `${Math.round(ms)} ${f}`),
    }));
}

await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute' + (o.q || ''));
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 600);
  await startGame(b);
  await b.send('Profiler.enable');
  await b.send('Profiler.setSamplingInterval', { interval: 500 });
  await b.send('Profiler.start');
  await b.eval(`(game.teleport(${AX}, undefined, ${AZ}), 1)`);
  await b.sleep(SECS * 1000);
  const prof = (await b.send('Profiler.stop')).result.profile;
  console.log(
    await b.eval(
      `JSON.stringify({ maxStep: game.city.streamer.stats.maxStep, longest: (game.city.streamer.stats.longList || []).map((l) => [l[0], l[2] - l[1], l[3], l[4]]).sort((a, b) => b[1] - a[1]).slice(0, 8) })`,
    ),
  );
  for (const r of analyze(prof)) {
    console.log(`run ${r.ms} ms`);
    for (const l of r.top) console.log('   ', l);
  }
});
