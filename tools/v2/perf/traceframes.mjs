#!/usr/bin/env node
// Reads a Chrome trace of the app (tools/v2/perf/benchtrace.mjs) and explains the long frames: for every gap between two
// rAF callbacks of the renderer main thread over --gap ms, the time each thread of interest (renderer main, GPU main,
// compositor) spent in its top-level slices inside the gap, by name.
//   node --max-old-space-size=8000 tools/v2/perf/traceframes.mjs <trace.json> [--gap 100] [--top 8]
import fs from 'node:fs';

const argv = process.argv.slice(2);
const file = argv[0];
const o = {};
for (let i = 1; i < argv.length; i++) {
  if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1];
}
const GAP = +(o.gap || 100);
const TOP = +(o.top || 8);

const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const ev = Array.isArray(raw) ? raw : raw.traceEvents;

// thread names
const tname = new Map();
const pname = new Map();
for (const e of ev) {
  if (e.ph === 'M' && e.name === 'thread_name')
    tname.set(`${e.pid}:${e.tid}`, e.args.name);
  if (e.ph === 'M' && e.name === 'process_name') pname.set(e.pid, e.args.name);
}
// the renderer main thread with the most rAF callbacks is the game
const rafBy = new Map();
for (const e of ev) {
  if (e.name === 'FireAnimationFrame' && e.ph === 'X') {
    const k = `${e.pid}:${e.tid}`;
    if (!rafBy.has(k)) rafBy.set(k, []);
    rafBy.get(k).push(e);
  }
}
let mainK = null;
for (const [k, l] of rafBy)
  if (!mainK || l.length > rafBy.get(mainK).length) mainK = k;
if (!mainK) {
  console.log('no FireAnimationFrame events');
  process.exit(1);
}
const rafs = rafBy.get(mainK).sort((a, b) => a.ts - b.ts);
const mainPid = +mainK.split(':')[0];
const threads = {};
for (const [k, n] of tname) {
  const pid = +k.split(':')[0];
  const pn = pname.get(pid) || '';
  if (k === mainK) threads[k] = 'main';
  else if (n === 'CrGpuMain') threads[k] = 'gpu';
  else if (n === 'VizCompositorThread') threads[k] = 'viz';
  else if (pid === mainPid && n === 'Compositor') threads[k] = 'cc';
  else if (
    pid === mainPid &&
    /^V8 DefaultWorker|ThreadPoolForegroundWorker/.test(n)
  )
    threads[k] = 'rworker';
  else if (/gpu/i.test(pn) && /ThreadPool|GpuWatchdog|CrGpu/.test(n))
    threads[k] = 'gpuaux';
}
console.log('main thread', mainK, tname.get(mainK), 'rAFs', rafs.length);
// complete events per thread of interest, sorted
const byT = {};
for (const e of ev) {
  if (e.ph !== 'X' || !e.dur) continue;
  const t = threads[`${e.pid}:${e.tid}`];
  if (!t) continue;
  (byT[t] ||= []).push(e);
}
for (const t in byT) byT[t].sort((a, b) => a.ts - b.ts);

// top-level only: an event fully inside a previous event of the same thread is a child
function topLevel(list) {
  const out = [];
  let end = -1;
  for (const e of list) {
    if (e.ts >= end) {
      out.push(e);
      end = e.ts + e.dur;
    }
  }
  return out;
}
// one level down: children of a top-level slice, to see what a long task was made of
function inWindow(list, a, b) {
  const r = {};
  for (const e of list) {
    if (e.ts + e.dur < a || e.ts > b) continue;
    const s = Math.max(a, e.ts);
    const f = Math.min(b, e.ts + e.dur);
    r[e.name] = (r[e.name] || 0) + (f - s) / 1000;
  }
  return Object.entries(r)
    .sort((x, y) => y[1] - x[1])
    .slice(0, TOP)
    .map(([k, v]) => `${k} ${v.toFixed(1)}`)
    .join(', ');
}
const tops = {};
for (const t in byT) tops[t] = topLevel(byT[t]);
const all = {};
for (const t in byT) all[t] = byT[t];

const gaps = [];
for (let i = 1; i < rafs.length; i++) {
  const g = (rafs[i].ts - rafs[i - 1].ts) / 1000;
  gaps.push(g);
  if (g < GAP) continue;
  const a = rafs[i - 1].ts;
  const b = rafs[i].ts;
  console.log(
    `\n=== gap ${g.toFixed(1)} ms at +${((a - rafs[0].ts) / 1e6).toFixed(2)} s, rAF before ${(rafs[i - 1].dur / 1000).toFixed(1)} ms`,
  );
  for (const t of ['main', 'cc', 'viz', 'gpu', 'gpuaux', 'rworker']) {
    if (!tops[t]) continue;
    console.log(`  ${t.padEnd(7)} top: ${inWindow(tops[t], a, b)}`);
    if (t === 'main' || t === 'gpu')
      console.log(`  ${t.padEnd(7)} all: ${inWindow(all[t], a, b)}`);
  }
}
gaps.sort((x, y) => x - y);
const q = (p) =>
  gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * p))].toFixed(1);
console.log(
  `\nrAF gaps: n ${gaps.length} p50 ${q(0.5)} p95 ${q(0.95)} p99 ${q(0.99)} max ${q(1)}`,
);
// whole-window shares per thread
const span = (rafs[rafs.length - 1].ts - rafs[0].ts) / 1000;
for (const t of ['main', 'gpu', 'viz']) {
  if (!tops[t]) continue;
  let busy = 0;
  for (const e of tops[t]) busy += e.dur / 1000;
  console.log(
    `${t}: busy ${((100 * busy) / span).toFixed(0)} % of ${span.toFixed(0)} ms; top: ${inWindow(tops[t], rafs[0].ts, rafs[rafs.length - 1].ts)}`,
  );
  if (t === 'gpu')
    console.log(
      `gpu all: ${inWindow(all[t], rafs[0].ts, rafs[rafs.length - 1].ts)}`,
    );
}
