#!/usr/bin/env node
// What runs inside the streamer's long steps (60 fps pass, Nov 22, agent S). Drives a car through downtown (headless)
// with the CPU profiler sampling every 0.5 ms, then takes the streamer's long-step list (game.city.streamer.stats.longList:
// [kind, start, end] in performance.now() ms, every step over 60 ms; --min lowers the threshold via stats.longMin) and
// sums the profile samples inside those windows: by function (self time), by the innermost tilebuild / tileBatch / stream
// frame (where in the build), and the GC share.
//   node tools/v2/perf/longsteps_nov22.mjs [--port 5200] [--at 407,-110] [--secs 25] [--q "&foo=0"] [--out name]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    o[argv[i].slice(2)] =
      argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const [X, Z] = String(o.at || '407,-110')
  .split(',')
  .map(Number);
const SECS = +(o.secs || 25);

// --jsflags "...": V8 flags on top of the app's own (desktop/app/main.cjs), for GC A/B runs
const JSF = [
  '--max-old-space-size=4096 --max-semi-space-size=64',
  o.jsflags || '',
]
  .join(' ')
  .trim();
const opts = {
  width: 1280,
  height: 720,
  maxSeconds: 600,
  extraArgs: [`--js-flags=${JSF}`],
};
await withBrowser(opts, async (b) => {
  await b.goto(`http://127.0.0.1:${o.port || 5200}/?mute${o.q || ''}`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(`(() => { game.teleport(${X}, null, ${Z}); return 1; })()`);
  await b.sleep(20000);
  await b.eval(
    `(() => { const p = game.player.position; const V = p.clone(); V.x += 4; const v = game.vehicles.spawn('sedan', V, 0, { snap: true }); if (v) game.enterVehicle(v); return !!v; })()`,
  );
  await b.key('KeyW', true, 'w');
  await b.sleep(1500);
  await b.eval(
    `(() => { const s = game.city?.streamer?.stats; if (s) { s.longList = []; s.longSteps = {}; s.longMin = 30; } return 1; })()`,
  );
  // --gctrace: also record V8 GC trace events (MajorGC by reason) for the same window
  const gcEvents = [];
  let traceDone = null;
  if (o.gctrace) {
    traceDone = new Promise((res) => {
      b.on((method, params) => {
        if (method === 'Tracing.dataCollected') {
          for (const e of params.value) {
            if (e.name === 'MajorGC' || e.name === 'MinorGC') {
              gcEvents.push(e);
            }
          }
        } else if (method === 'Tracing.tracingComplete') {
          res();
        }
      });
    });
    await b.send('Tracing.start', {
      transferMode: 'ReportEvents',
      traceConfig: {
        includedCategories: ['v8.gc', 'devtools.timeline'],
        recordMode: 'recordAsMuchAsPossible',
      },
    });
  }
  await b.send('Profiler.enable');
  await b.send('Profiler.setSamplingInterval', { interval: 500 });
  await b.send('Profiler.start');
  // clock calibration: a function that spins 5 ms and returns its start time shows up in the profile by name
  const pMark = await b.eval(
    '(function __psClockMark() { const t = performance.now(); while (performance.now() - t < 5); return t; })()',
  );
  await b.sleep(SECS * 1000);
  const { profile } = (await b.send('Profiler.stop')).result;
  const gcByType = {};
  if (o.gctrace) {
    await b.send('Tracing.end');
    await traceDone;
    for (const e of gcEvents) {
      if (e.ph !== 'X') {
        continue;
      }
      const k = e.name + ' ' + (e.args?.type || '');
      const g = (gcByType[k] ||= { n: 0, ms: 0, max: 0, over50: 0 });
      g.n++;
      g.ms += e.dur / 1000;
      g.max = Math.max(g.max, e.dur / 1000);
      if (e.dur > 50000) {
        g.over50++;
      }
    }
    for (const g of Object.values(gcByType)) {
      g.ms = Math.round(g.ms);
      g.max = Math.round(g.max);
    }
  }
  const stats = await b.eval(
    'JSON.stringify({ longList: game.city?.streamer?.stats?.longList || [], longSteps: game.city?.streamer?.stats?.longSteps, maxStep: game.city?.streamer?.stats?.maxStep })',
  );
  const st = JSON.parse(stats);
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  // profile time (µs) -> performance.now() ms, from the first sample inside __psClockMark
  let markUs = null;
  {
    let tt = profile.startTime;
    for (let i = 0; i < profile.samples.length && markUs === null; i++) {
      tt += profile.timeDeltas[i] || 0;
      if (
        byId.get(profile.samples[i]).callFrame.functionName === '__psClockMark'
      ) {
        markUs = tt;
      }
    }
  }
  if (markUs === null) {
    throw new Error('clock mark not found in the profile');
  }
  const toNow = (us) => pMark + (us - markUs) / 1000;
  const parent = new Map();
  for (const n of profile.nodes) {
    for (const c of n.children || []) {
      parent.set(c, n.id);
    }
  }
  const key = (n) =>
    `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url
      .replace(/^.*\/src\//, 'src/')
      .replace(/^.*node_modules\//, 'nm/')
      .replace(/\?.*$/, '')}:${n.callFrame.lineNumber + 1}`;
  const windows = st.longList.map((l) => [l[0], l[1], l[2]]);
  const self = {};
  const where = {};
  const kinds = {};
  let inMs = 0;
  let gcAll = 0;
  let t = profile.startTime;
  for (let i = 0; i < profile.samples.length; i++) {
    t += profile.timeDeltas[i] || 0;
    const now = toNow(t);
    if (
      byId.get(profile.samples[i]).callFrame.functionName ===
      '(garbage collector)'
    ) {
      gcAll += (profile.timeDeltas[i + 1] || 500) / 1000;
    }
    const w = windows.find((x) => now >= x[1] && now <= x[2]);
    if (!w) {
      continue;
    }
    const dt = (profile.timeDeltas[i + 1] || 500) / 1000;
    inMs += dt;
    kinds[w[0]] = (kinds[w[0]] || 0) + dt;
    const n = byId.get(profile.samples[i]);
    const k = key(n);
    self[k] = (self[k] || 0) + dt;
    // innermost frame of the city build code
    let wk = '(none)';
    for (let p = profile.samples[i]; p != null; p = parent.get(p)) {
      const pn = byId.get(p);
      if (
        /world\/miami\/(tilebuild|tileBatch|stream|bldmodels|city)\.js/.test(
          pn.callFrame.url,
        )
      ) {
        wk = key(pn);
        break;
      }
    }
    if (/garbage collector/.test(k)) {
      wk = '(GC)';
    }
    where[wk] = (where[wk] || 0) + dt;
  }
  const top = (m, n) =>
    Object.entries(m)
      .sort((a, c) => c[1] - a[1])
      .slice(0, n)
      .map(([k, v]) => `${v.toFixed(0)}ms ${k}`);
  const out = {
    at: [X, Z],
    secs: SECS,
    longSteps: st.longSteps,
    maxStep: st.maxStep,
    windows: windows.length,
    windowMs: Math.round(windows.reduce((s, w) => s + (w[2] - w[1]), 0)),
    sampledMs: Math.round(inMs),
    gcMsAll: Math.round(gcAll),
    jsflags: JSF,
    gcByType,
    byKind: kinds,
    where: top(where, 30),
    self: top(self, 30),
  };
  fs.writeFileSync(
    `docs/v2/reports/longsteps-${o.out || 'run'}.json`,
    JSON.stringify(out, null, 1),
  );
  console.log(JSON.stringify(out, null, 1));
});
