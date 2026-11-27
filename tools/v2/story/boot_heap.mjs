#!/usr/bin/env node
// Boot memory probe (Nov 25): what fills the JS heap by the time the game is playable? Opens a blank page on the dev
// server's origin, starts V8's sampling heap profiler, then loads the game, so the profile covers the whole boot. After
// the title screen it collects garbage and prints the live heap by allocation site and by file, plus the heap usage
// split (JS heap, array buffers), into --out.
//   node tools/v2/story/boot_heap.mjs --port 5219 [--q '&foo=1'] [--out docs/v2/reports/boot-heap.json]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const o = {};
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) continue;
  const k = args[i].slice(2);
  o[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
}
const PORT = o.port || 5219;
const OUT = path.resolve(String(o.out || 'docs/v2/reports/boot-heap.json'));
const BASE = `http://127.0.0.1:${PORT}/`;
const heapMB = `Math.round(performance.memory.usedJSHeapSize / 1e6)`;

// the live size per allocation site and per file from a sampling profile
function summarize(prof) {
  const sites = new Map();
  const files = new Map();
  const walk = (n, stack) => {
    const f = n.callFrame;
    const file = String(f.url || '')
      .split('/')
      .slice(-2)
      .join('/')
      .replace(/\?.*$/, '');
    const key = `${f.functionName || '(anon)'} ${file}:${f.lineNumber + 1}`;
    const here = stack.concat(key).slice(-4);
    if (n.selfSize) {
      const k = here.join(' < ');
      sites.set(k, (sites.get(k) || 0) + n.selfSize);
      files.set(file, (files.get(file) || 0) + n.selfSize);
    }
    for (const c of n.children || []) walk(c, here);
  };
  walk(prof.head, []);
  const top = (m, n) =>
    [...m.entries()]
      .sort((x, y) => y[1] - x[1])
      .slice(0, n)
      .map(([k, v]) => [k, Math.round(v / 1e6)]);
  return { topSites: top(sites, 50), topFiles: top(files, 30) };
}

await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  await b.goto(BASE + 'favicon.ico');
  await b.sleep(800);
  await b.send('HeapProfiler.enable');
  await b.send('HeapProfiler.startSampling', { samplingInterval: 256 * 1024 });
  await b.goto(BASE + '?mute' + (o.q || ''));
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.sleep(Number(o.wait || 10) * 1000);
  const before = await b.eval(heapMB);
  await b.send('HeapProfiler.collectGarbage');
  const after = await b.eval(heapMB);
  const usage = (await b.send('Runtime.getHeapUsage')).result || {};
  const resp = await b.send('HeapProfiler.getSamplingProfile');
  await b.send('HeapProfiler.stopSampling');
  const prof = resp.result?.profile;
  const out = {
    when: new Date().toISOString(),
    q: o.q || '',
    heapMB: before,
    heapAfterGcMB: after,
    usageMB: Object.fromEntries(
      Object.entries(usage).map(([k, v]) => [k, Math.round(v / 1e6)]),
    ),
    ...(prof ? summarize(prof) : { error: 'no profile' }),
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log('heap', before, 'MB, after GC', after, 'MB', out.usageMB);
  for (const [k, v] of out.topFiles || [])
    console.log(String(v).padStart(6), k);
  for (const [k, v] of (out.topSites || []).slice(0, 30))
    console.log(String(v).padStart(6), k);
});
