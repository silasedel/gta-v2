#!/usr/bin/env node
// In-app CPU profile (overnight 60 fps, Nov 22, Agent R): runs the bench route in the Mac app (unpackaged Electron on a
// web build, fullscreen, like tools/v2/bench.mjs), attaches the DevTools protocol, and records a CPU profile of N seconds
// in the middle of one segment, plus the per-pass census of tools/v2/perf/passes_nov22.mjs. Hold BENCH_LOCK while it runs.
//   node tools/v2/perf/appprof_nov22.mjs --web <build> --seg keys [--q "&foo=0"] [--secs 8] [--out name]
// Output: docs/v2/reports/appprof-<out>.cpuprofile (raw) and a summary of the render tree printed to stdout.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--')) {
    const k = a[i].slice(2);
    o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
  }
}
const seg = o.seg || 'keys';
const secs = +(o.secs || 8);
const port = 9400 + Math.floor(Math.random() * 400);
const out = path.resolve(`docs/v2/reports/appprof-${o.out || seg}.cpuprofile`);
const q = [
  'mute',
  `bench=prof`,
  'benchroute=full',
  `benchonly=${seg}`,
  (o.q || '').replace(/^&/, ''),
]
  .filter(Boolean)
  .join('&');
const app = spawn(
  'npx',
  [
    'electron',
    'desktop/app',
    `--remote-debugging-port=${port}`,
    `--ps-web-root=${path.resolve(o.web)}`,
    `--ps-query=${q}`,
    '--ps-fullscreen',
    '--ps-test-profile',
  ],
  { stdio: 'ignore', detached: true },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const kill = () => {
  try {
    process.kill(-app.pid, 'SIGTERM'); // the whole group: npx, electron and the app
  } catch (e) {
    /* gone */
  }
};
const guard = setTimeout(() => {
  console.log('timeout');
  kill();
  process.exit(1);
}, 600000);

let ws = null;
let id = 0;
const pending = new Map();
function send(method, params = {}) {
  return new Promise((res) => {
    const n = ++id;
    pending.set(n, res);
    ws.send(JSON.stringify({ id: n, method, params }));
  });
}
async function evalJs(expr) {
  const r = await send('Runtime.evaluate', {
    expression: expr,
    awaitPromise: true,
    returnByValue: true,
  });
  return r.result?.result?.value;
}

try {
  let target = null;
  for (let i = 0; i < 120 && !target; i++) {
    await sleep(1000);
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      target = list.find(
        (t) =>
          t.type === 'page' &&
          /index\.html|127\.0\.0\.1|localhost|app:/.test(t.url),
      );
    } catch (e) {
      /* not up yet */
    }
  }
  if (!target) throw new Error('no page target');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
  });
  for (let i = 0; i < 400; i++) {
    await sleep(1000);
    const st = await evalJs(
      `JSON.stringify({ seg: window.game?.bench?.seg?.id || null, t: window.game?.bench?.seg ? (performance.now() - game.bench.seg.t0) / 1000 : 0 })`,
    ).catch(() => null);
    const s = st ? JSON.parse(st) : {};
    if (s.seg === seg && s.t > 6) break;
  }
  await send('Profiler.enable');
  await send('Profiler.setSamplingInterval', { interval: 200 });
  await evalJs(
    `(() => { window.__rf = 0; (function f() { window.__rf++; requestAnimationFrame(f); })(); return 1; })()`,
  );
  await send('Profiler.start');
  await sleep(secs * 1000);
  const r = await send('Profiler.stop');
  const prof = r.result.profile;
  prof.frames = await evalJs('window.__rf');
  prof.renderInfo = await evalJs(
    `JSON.stringify({ calls: game.renderer.info.render.calls, sys: Object.entries(game.perf?.sysAvg || {}).sort((x, y) => y[1] - x[1]).slice(0, 10).map(([k, v]) => k + ':' + (+v).toFixed(1)).join(' ') })`,
  );
  fs.writeFileSync(out, JSON.stringify(prof));
  console.log(
    'frames',
    prof.frames,
    'in',
    secs,
    's',
    prof.renderInfo,
    '->',
    out,
  );
} catch (e) {
  console.log('ERROR', e.message);
} finally {
  clearTimeout(guard);
  kill();
  await sleep(1500);
  process.exit(0);
}
