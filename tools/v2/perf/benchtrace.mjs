#!/usr/bin/env node
// Chrome trace of the built-in benchmark in the Mac app (morning Nov 20: frames with a 200-570 ms gap but only 33-85 ms of
// main-thread work; what fills the rest?). Runs the packaged app (or --web build) exactly like tools/v2/bench.mjs, with
// a DevTools port, waits until the benchmark reaches --seg (default "downtown") and records a browser-wide trace (all
// processes: renderer main thread, compositor, GPU process) for --secs seconds. Then prints the longest frames of the
// renderer with what ran on the renderer main thread and the GPU process main thread inside each of them.
//   node tools/v2/perf/benchtrace.mjs --label tr1 [--app desktop/dist/mac-arm64/Southline.app] [--seg downtown]
//        [--secs 15] [--q "&foo=1"] [--preset high]
// Trace file: <scratch or /tmp>/trace-<label>.json (load it in chrome://tracing or Perfetto).
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    o[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const label = o.label || 'trace';
const SEG = o.seg || 'downtown';
const SECS = +(o.secs || 15);
const PORT = +(o.port || 9473);
const outDir = o.out || process.env.TMPDIR || os.tmpdir();
const traceFile = path.join(outDir, `trace-${label}.json`);
const benchOut = path.join(outDir, `bench-${label}.json`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const q = [
  'mute',
  `benchpreset=${o.preset || 'high'}`,
  (o.q || '').replace(/^&/, ''),
]
  .filter(Boolean)
  .join('&');
const appArgs = [
  `--ps-bench=${label}`,
  `--ps-bench-out=${benchOut}`,
  `--ps-query=${q}`,
  '--ps-fullscreen',
  `--remote-debugging-port=${PORT}`,
];
// --jsflags "...": extra V8 flags for the renderer (as tools/v2/bench.mjs)
if (o.jsflags) appArgs.push(`--ps-js-flags=${o.jsflags}`);
// --appargs "--ps-disable-features=X ...": extra app switches (A/B of Chromium features)
if (o.appargs) appArgs.push(...String(o.appargs).split(' ').filter(Boolean));
let proc;
if (o.web) {
  // --web <dir>: unpackaged Electron on a web build (as tools/v2/bench.mjs --web)
  proc = spawn(
    path.resolve('node_modules/.bin/electron'),
    ['desktop/app', `--ps-web-root=${path.resolve(o.web)}`, ...appArgs],
    { stdio: 'ignore' },
  );
} else {
  const app = path.resolve(o.app || 'desktop/dist/mac-arm64/Southline.app');
  proc = spawn(path.join(app, 'Contents/MacOS/Southline'), appArgs, {
    stdio: 'ignore',
  });
}
const killApp = () => {
  try {
    proc.kill(o.web ? 'SIGTERM' : 'SIGKILL');
  } catch (e) {
    /* gone */
  }
};
process.on('exit', killApp);

// ---- minimal DevTools clients (browser target for tracing, page target for polling the bench)
function client(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) {
      pending.get(d.id)(d);
      pending.delete(d.id);
    } else if (d.method) {
      for (const l of listeners) l(d);
    }
  };
  const ready = new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = j;
  });
  const send = (method, params = {}) =>
    new Promise((res) => {
      const i = ++id;
      pending.set(i, res);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  return { ws, ready, send, on: (f) => listeners.push(f) };
}

let pageUrl = null;
let browserUrl = null;
for (let i = 0; i < 240 && !pageUrl; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
    const pg = list.find((t) => t.type === 'page' && /index\.html/.test(t.url));
    if (pg) pageUrl = pg.webSocketDebuggerUrl;
    browserUrl = (
      await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()
    ).webSocketDebuggerUrl;
  } catch (e) {
    /* not up yet */
  }
  if (!pageUrl) await sleep(500);
}
if (!pageUrl) throw new Error('app did not start');
const page = client(pageUrl);
await page.ready;
const br = client(browserUrl);
await br.ready;

async function segNow() {
  const r = await page.send('Runtime.evaluate', {
    expression: `(() => { const b = globalThis.game?.bench; return b?.seg ? b.seg.id + (b.seg.settle ? ':settle' : '') : (b?.done ? 'done' : ''); })()`,
    returnByValue: true,
  });
  return r.result?.result?.value || '';
}
let seg = '';
for (let i = 0; i < 1200; i++) {
  seg = await segNow();
  if (seg === SEG || seg === 'done') break;
  await sleep(250);
}
console.log(
  'segment',
  seg,
  'load',
  execSync('uptime')
    .toString()
    .trim()
    .replace(/.*averages?: /, ''),
);
if (seg !== SEG) process.exit(1);

// --delay <s>: wait this long into the segment before recording
if (o.delay) await sleep(+o.delay * 1000);
// --light: no V8 / Blink categories (they slow the main thread a lot); enough for rAF, GPU process and compositor
// --cats a,b,c: exactly these categories (e.g. GC only over a whole segment: "v8.gc,disabled-by-default-v8.gc,devtools.timeline")
const cats = o.cats
  ? String(o.cats).split(',')
  : o.light
    ? [
        'devtools.timeline',
        'disabled-by-default-devtools.timeline.frame',
        'toplevel',
        'cc',
        'viz',
        'gpu',
        'gpu.angle',
        'disabled-by-default-gpu.service',
        'v8.gc',
        'disabled-by-default-v8.gc',
      ]
    : [
        'devtools.timeline',
        'disabled-by-default-devtools.timeline',
        'disabled-by-default-devtools.timeline.frame',
        'toplevel',
        'v8',
        'v8.execute',
        'disabled-by-default-v8.gc',
        'blink',
        'cc',
        'viz',
        'gpu',
        'gpu.angle',
        'disabled-by-default-gpu.service',
        'gpu.capture',
        'scheduler',
        'benchmark',
      ];
await br.send('Tracing.start', {
  transferMode: 'ReturnAsStream',
  traceConfig: {
    includedCategories: cats,
    recordMode: 'recordAsMuchAsPossible',
  },
});
await sleep(SECS * 1000);
const done = new Promise((r) =>
  br.on((m) => m.method === 'Tracing.tracingComplete' && r(m.params)),
);
await br.send('Tracing.end');
const { stream } = await done;
const fd = fs.openSync(traceFile, 'w');
for (;;) {
  const r = (await br.send('IO.read', { handle: stream, size: 8 << 20 }))
    .result;
  fs.writeSync(fd, r.base64Encoded ? Buffer.from(r.data, 'base64') : r.data);
  if (r.eof) break;
}
fs.closeSync(fd);
await br.send('IO.close', { handle: stream });
console.log(
  'trace',
  traceFile,
  (fs.statSync(traceFile).size / 1e6).toFixed(1),
  'MB',
);
killApp();
process.exit(0);
