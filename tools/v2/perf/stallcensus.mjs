#!/usr/bin/env node
// Stall census of an app trace (tools/v2/perf/benchtrace.mjs --light): for every game frame interval over --gap ms
// (start to start of the game's rAF callbacks), where the renderer main thread's time went:
//   raf      the game's rAF callback (JS work, minus the GC and GPU waits inside it)
//   timer    setTimeout / setInterval tasks (minus GC and GPU waits)
//   micro    promise continuations (loaders' onLoad chains)
//   msg      worker / postMessage handlers
//   other    other tasks
//   gc       V8 GC (MajorGC / MinorGC), wherever it ran
//   gpuwait  synchronous waits on the GPU process (WaitForToken, WaitForCmd, GetProgramiv, Finish ...)
//   idle     the main thread did nothing (waiting for the next vsync / the compositor)
// Prints the totals over all long intervals and the 10 worst intervals.
//   node --max-old-space-size=8000 tools/v2/perf/stallcensus.mjs <trace.json> [--gap 50]
import fs from 'node:fs';

const argv = process.argv.slice(2);
const file = argv[0];
const o = {};
for (let i = 1; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    o[argv[i].slice(2)] = argv[i + 1];
  }
}
const GAP = +(o.gap || 50);

const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const ev = Array.isArray(raw) ? raw : raw.traceEvents;

// the game's main thread: the one with the most rAF callbacks
const rafCount = new Map();
for (const e of ev) {
  if (e.name === 'FireAnimationFrame') {
    const k = `${e.pid}:${e.tid}`;
    rafCount.set(k, (rafCount.get(k) || 0) + 1);
  }
}
const mainK = [...rafCount].sort((a, b) => b[1] - a[1])[0][0];
const main = [];
for (const e of ev) {
  if (`${e.pid}:${e.tid}` === mainK && e.ph === 'X' && e.dur) {
    main.push(e);
  }
}
main.sort((a, b) => a.ts - b.ts);

// game frames: rAF callbacks that did work (the 120 Hz pump's skipped ticks are a few microseconds)
const frames = main.filter(
  (e) => e.name === 'FireAnimationFrame' && e.dur > 1500,
);
const tasks = [];
{
  let end = -1;
  for (const e of main) {
    if (
      e.ts >= end &&
      (e.name === 'ThreadControllerImpl::RunTask' ||
        e.name === 'BlinkScheduler_PerformMicrotaskCheckpoint')
    ) {
      tasks.push(e);
      end = e.ts + e.dur;
    }
  }
}
const isGc = (n) => n === 'MajorGC' || n === 'MinorGC';
const isWait = (n) =>
  /WaitForToken|WaitForCmd|WaitForGetOffset|GetProgramiv|GetShaderiv|CommandBufferHelper::Finish|ReadPixels/.test(
    n,
  );

function overlap(e, a, b) {
  return Math.max(0, Math.min(b, e.ts + e.dur) - Math.max(a, e.ts)) / 1000;
}

// leaf-ish events (GC, waits) do not nest in each other in practice; count the outermost of each kind
function sumKind(list, a, b, test) {
  let t = 0;
  let end = -1;
  for (const e of list) {
    if (e.ts + e.dur < a || e.ts > b || !test(e.name)) {
      continue;
    }
    if (e.ts < end) {
      continue;
    }
    t += overlap(e, a, b);
    end = e.ts + e.dur;
  }
  return t;
}

// first index in main with ts >= t
function lower(t) {
  let lo = 0;
  let hi = main.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (main[m].ts < t) {
      lo = m + 1;
    } else {
      hi = m;
    }
  }
  return lo;
}

function classify(task) {
  // the main kind of a top-level task, by its first meaningful child
  if (task.name === 'BlinkScheduler_PerformMicrotaskCheckpoint') {
    return 'micro';
  }
  let kind = 'other';
  for (let i = lower(task.ts); i < main.length; i++) {
    const e = main[i];
    if (e.ts > task.ts + task.dur) {
      break;
    }
    if (
      e.name === 'FireAnimationFrame' ||
      e.name === 'ProxyMain::BeginMainFrame'
    ) {
      return 'raf';
    }
    if (e.name === 'TimerFire') {
      kind = 'timer';
      break;
    }
    if (e.name === 'HandlePostMessage') {
      kind = 'msg';
      break;
    }
    if (e.name === 'BlinkScheduler_PerformMicrotaskCheckpoint') {
      kind = 'micro';
    }
    if (isGc(e.name) && kind === 'other') {
      kind = 'gctask';
    }
  }
  return kind;
}

const totals = {};
const worst = [];
let longN = 0;
let ti = 0;
for (let i = 1; i < frames.length; i++) {
  const a = frames[i - 1].ts;
  const b = frames[i].ts;
  const gap = (b - a) / 1000;
  if (gap < GAP) {
    continue;
  }
  longN++;
  const row = { gap, at: (a - frames[0].ts) / 1e6 };
  // tasks overlapping the window
  while (ti < tasks.length && tasks[ti].ts + tasks[ti].dur < a) {
    ti++;
  }
  let busy = 0;
  for (let k = ti; k < tasks.length && tasks[k].ts < b; k++) {
    const t = tasks[k];
    const ms = overlap(t, a, b);
    if (!ms) {
      continue;
    }
    busy += ms;
    const ta = Math.max(a, t.ts);
    const tb = Math.min(b, t.ts + t.dur);
    // children of the task inside the window (they start at or after the task)
    const kids = [];
    for (let j = lower(t.ts); j < main.length; j++) {
      const e = main[j];
      if (e.ts > tb) {
        break;
      }
      if (e.ts + e.dur >= ta && e !== t) {
        kids.push(e);
      }
    }
    const gc = sumKind(kids, ta, tb, isGc);
    const wait = sumKind(kids, ta, tb, isWait);
    let kind = classify(t);
    if (kind === 'gctask') {
      kind = 'other';
    }
    row.gc = (row.gc || 0) + gc;
    row.gpuwait = (row.gpuwait || 0) + wait;
    row[kind] = (row[kind] || 0) + Math.max(0, ms - gc - wait);
  }
  row.idle = Math.max(0, gap - busy);
  for (const k in row) {
    if (k !== 'gap' && k !== 'at') {
      totals[k] = (totals[k] || 0) + row[k];
    }
  }
  totals.gap = (totals.gap || 0) + gap;
  worst.push(row);
}
const fmt = (r) =>
  Object.entries(r)
    .filter(([k, v]) => k !== 'at' && v >= 0.5)
    .sort((x, y) => (x[0] === 'gap' ? -1 : y[0] === 'gap' ? 1 : y[1] - x[1]))
    .map(([k, v]) => `${k} ${v.toFixed(0)}`)
    .join(', ');
const span = (frames[frames.length - 1].ts - frames[0].ts) / 1e6;
console.log(
  `${frames.length} game frames in ${span.toFixed(1)} s (${(frames.length / span).toFixed(1)} fps); ${longN} intervals over ${GAP} ms`,
);
console.log(`totals (ms): ${fmt(totals)}`);
worst.sort((x, y) => y.gap - x.gap);
for (const r of worst.slice(0, 10)) {
  console.log(`  +${r.at.toFixed(2)} s: ${fmt(r)}`);
}
