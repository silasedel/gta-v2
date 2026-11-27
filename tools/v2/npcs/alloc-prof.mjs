#!/usr/bin/env node
// Allocation hot spots of the ped code (Nov 20): stands downtown, lets the street fill, then samples the JS heap
// allocations (CDP HeapProfiler sampling) for a few seconds and prints the top allocating functions in src/npc/
// (self bytes, file:line). Also reports bytes per update call of the two ped tiers.
//   node tools/v2/npcs/alloc-prof.mjs [--x 407 --z -110] [--seconds 8] [--settle 28] [--q "..."] [--tag before] [--all]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    opt[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const X = Number(opt.x ?? 407);
const Z = Number(opt.z ?? -110);
const SECONDS = Number(opt.seconds ?? 8);
const TAG = opt.tag || 'run';

// per-call heap growth of game.peds.update and the people.v2 updater (calls with a GC inside are skipped)
const WRAP = `(() => {
  const AL = (window.__al = { on: false, peds: [0, 0], people: [0, 0], dp: [], dq: [] });
  const P = game.peds, orig = P.update;
  P.update = function (dt) {
    if (!AL.on) return orig.call(this, dt);
    const m0 = performance.memory.usedJSHeapSize;
    const r = orig.call(this, dt);
    const d = performance.memory.usedJSHeapSize - m0;
    if (d >= 0) { AL.peds[0] += d; AL.peds[1]++; AL.dp.push(d); }
    return r;
  };
  const U = game.updaters || [];
  const i = U.findIndex((f) => /updateCrowd/.test(String(f)));
  if (i >= 0) {
    const f0 = U[i];
    U[i] = (dt) => {
      if (!AL.on) return f0(dt);
      const m0 = performance.memory.usedJSHeapSize;
      const r = f0(dt);
      const d = performance.memory.usedJSHeapSize - m0;
      if (d >= 0) { AL.people[0] += d; AL.people[1]++; AL.dq.push(d); }
      return r;
    };
  }
  // per character pose update (arch/character.js update; the near tier calls it once per person per frame)
  AL.dc = [];
  const hooked = new WeakSet();
  const hookChars = () => {
    for (const p of game.peds.list) {
      const ch = p.char;
      if (!p.active || !ch || hooked.has(ch)) continue;
      hooked.add(ch);
      const o = ch.update;
      ch.update = function (dt, anim) {
        if (!AL.on) return o.call(this, dt, anim);
        const m0 = performance.memory.usedJSHeapSize;
        const r = o.call(this, dt, anim);
        const d = performance.memory.usedJSHeapSize - m0;
        if (d >= 0 && AL.dc.length < 20000) AL.dc.push(d);
        return r;
      };
    }
  };
  hookChars();
  AL.hookT = setInterval(hookChars, 500);
  return 1;
})()`;

const res = {};
const pct = (a, q) => {
  if (!a.length) return null;
  const b = a.slice().sort((x, y) => x - y);
  return b[Math.min(b.length - 1, Math.floor(b.length * q))];
};
await withBrowser(
  {
    width: 960,
    height: 540,
    maxSeconds: Number(opt.max ?? 360),
    extraArgs: ['--enable-precise-memory-info'],
  },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1' + (opt.q || ''));
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      480,
    );
    await startGame(b);
    await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 12;
      const q = game.city.randomSidewalkPoint?.({ x: ${X}, y: 0, z: ${Z} }, 40) || { x: ${X}, z: ${Z} };
      game.teleport(q.x, undefined, q.z, 0); return 1; })()`);
    await b.sleep(Number(opt.settle ?? 28) * 1000);
    await b.eval(WRAP);
    await b.eval('(__al.on = true, 1)');
    await b.send('HeapProfiler.enable');
    // Nov 20 r3: without the two include flags the sampling profile only lists objects still alive when it stops, so
    // the per-frame garbage (the thing to pool) never showed up and person loads dominated the list
    await b.send('HeapProfiler.startSampling', {
      samplingInterval: 1024,
      includeObjectsCollectedByMajorGC: true,
      includeObjectsCollectedByMinorGC: true,
    });
    await b.sleep(SECONDS * 1000);
    const stop = await b.send('HeapProfiler.stopSampling');
    const profile = stop.result?.profile;
    if (!profile)
      throw new Error(
        'no heap profile: ' + JSON.stringify(stop.error || stop).slice(0, 200),
      );
    const al = JSON.parse(
      await b.eval(
        '(__al.on = false, clearInterval(__al.hookT), JSON.stringify(__al))',
      ),
    );
    res.perCall = {
      peds: al.peds[1] ? Math.round(al.peds[0] / al.peds[1]) : null,
      people: al.people[1] ? Math.round(al.people[0] / al.people[1]) : null,
      calls: al.peds[1],
      // the median call has no spawn / person load in it: the steady per-frame garbage
      pedsMedian: pct(al.dp, 0.5),
      pedsP90: pct(al.dp, 0.9),
      peopleMedian: pct(al.dq, 0.5),
      peopleP90: pct(al.dq, 0.9),
      charUpdateMedian: pct(al.dc, 0.5),
      charUpdateP90: pct(al.dc, 0.9),
      charUpdateMean: al.dc.length
        ? Math.round(al.dc.reduce((a, b2) => a + b2, 0) / al.dc.length)
        : null,
    };
    res.live = JSON.parse(
      await b.eval(
        'JSON.stringify({ near: game.peds.list.filter((p) => p.active).length, crowd: game.people.crowd.count })',
      ),
    );
    // every sampled allocation is charged to the nearest src/npc/ frame on its stack (allocations inside three.js or
    // other code called from the ped code count for the ped line that called it), with the allocating leaf.
    // Nov 20 r3: split by tier: under peds.js update() (near people), under people.v2 updateCrowd (crowd), or other
    // (spawns from elsewhere, car-seat probes of new traffic drivers, talk bubbles); only the first two are per frame.
    const by = new Map();
    const tierBytes = { peds: 0, crowd: 0, other: 0 };
    const frameKey = (f) =>
      `${f.functionName || '(anon)'} ${f.url.replace(/^.*\/src\//, 'src/').replace(/\?.*$/, '')}:${f.lineNumber + 1}`;
    const tierOf = (f, tier) => {
      if (tier) return tier;
      if (/\/src\/npc\/peds\.js/.test(f.url) && f.functionName === 'update')
        return 'peds';
      if (
        /\/src\/npc\/people\.v2\.js/.test(f.url) &&
        f.functionName === 'updateCrowd'
      )
        return 'crowd';
      return null;
    };
    const walk = (n, npc, tier) => {
      const f = n.callFrame;
      const here = /\/src\/npc\//.test(f.url) ? frameKey(f) : npc;
      const t = tierOf(f, tier);
      const self = n.selfSize || 0;
      if (self && here) {
        const leaf = /\/src\/npc\//.test(f.url)
          ? ''
          : ' <- ' + (f.functionName || '(anon)');
        const k = (t || 'other') + ' | ' + here + leaf;
        by.set(k, (by.get(k) || 0) + self);
        tierBytes[t || 'other'] += self;
      }
      for (const c of n.children || []) walk(c, here, t);
    };
    walk(profile.head, null, null);
    res.top = [...by.entries()].sort((a, b2) => b2[1] - a[1]).slice(0, 50);
    res.tierBytesPerSecond = Object.fromEntries(
      Object.entries(tierBytes).map(([k, v]) => [k, Math.round(v / SECONDS)]),
    );
    let tot = 0;
    for (const v of by.values()) tot += v;
    res.npcBytes = tot;
    console.log(
      'per update call (bytes):',
      JSON.stringify(res.perCall),
      'live',
      JSON.stringify(res.live),
    );
    console.log('sampled bytes under src/npc:', tot, 'in', SECONDS, 's');
    console.log('per second by tier:', JSON.stringify(res.tierBytesPerSecond));
    for (const [k, v] of res.top)
      if (!/^other/.test(k) || opt.all) console.log(String(v).padStart(10), k);
    if (b.errors.length)
      console.log('ERRORS', [...new Set(b.errors)].slice(0, 10).join('\n'));
  },
);
fs.writeFileSync(
  `docs/v2/reports/npc-alloc-${TAG}.json`,
  JSON.stringify(res, null, 1),
);
