#!/usr/bin/env node
// ArrayBuffer census (Nov 20): which code holds the ~3 GB of ArrayBuffers. Typed-array constructors are wrapped before the
// game loads; every live buffer of 1 MB or more is remembered (WeakRef) with the call site that made it. After a few
// teleports the live ones are summed by call site, plus the WebAssembly memories (Rapier, Draco).
//   node tools/v2/perf/abcensus.mjs [--wait 25] [--q "&foo=1"]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    o[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const WAIT = +(o.wait || 25) * 1000;

const HOOK = `(() => {
  const MIN = 1 << 20;
  const live = [];
  const seenBuf = new WeakSet();
  const site = () => (new Error().stack || '').split('\\n').slice(3, 7).map((l) => l.trim().replace(/^at /, '').replace(/\\(?https?:\\/\\/[^/]+\\//, '').replace(/\\?[^:]*:/, ':').replace(/\\)$/, '')).join(' < ');
  for (const name of ['Float32Array', 'Float64Array', 'Uint8Array', 'Uint16Array', 'Uint32Array', 'Int8Array', 'Int16Array', 'Int32Array', 'Uint8ClampedArray']) {
    const N = globalThis[name];
    const W = class extends N {
      constructor(...a) {
        super(...a);
        const b = this.buffer;
        if (b.byteLength >= MIN && !seenBuf.has(b)) {
          seenBuf.add(b);
          live.push({ r: new WeakRef(b), s: site(), n: b.byteLength });
        }
      }
    };
    Object.defineProperty(W, 'name', { value: name });
    globalThis[name] = W;
  }
  const mems = [];
  const inst0 = WebAssembly.instantiate;
  WebAssembly.instantiate = async function (...a) {
    const r = await inst0.apply(this, a);
    const ins = r.instance || r;
    for (const k in ins.exports || {}) if (ins.exports[k] instanceof WebAssembly.Memory) mems.push(ins.exports[k]);
    return r;
  };
  window.__abCensus = () => {
    const by = new Map();
    let tot = 0;
    for (const e of live) {
      const b = e.r.deref();
      if (!b || b.byteLength === 0) continue;
      tot += b.byteLength;
      const k = e.s;
      const c = by.get(k) || { mb: 0, n: 0 };
      c.mb += b.byteLength / 1048576;
      c.n++;
      by.set(k, c);
    }
    const top = [...by].sort((a, b) => b[1].mb - a[1].mb).slice(0, 25).map(([k, c]) => [Math.round(c.mb), c.n, k]);
    return JSON.stringify({ trackedMB: Math.round(tot / 1048576), wasmMB: mems.map((m) => Math.round(m.buffer.byteLength / 1048576)), top });
  };
})()`;

await withBrowser({ width: 1280, height: 720, maxSeconds: 2700 }, async (b) => {
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });
  await b.goto('http://127.0.0.1:5200/?mute' + (o.q || ''));
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 600);
  await startGame(b);
  // --laps N: the appdrive tour (10 places) N times with a census after each lap; from lap 2 on it prints only the call
  // sites that grew (>= 8 MB)
  const TOUR = o.laps
    ? [
        [407, -110],
        [308, -1452],
        [715, -3080],
        [2332, -660],
        [2398, 660],
        [0, 1760],
        [-1210, 1045],
        [-660, -55],
        [-1320, 3190],
        [-1155, 5500],
      ]
    : [
        [407, -110],
        [2745, -660],
        [407, -110],
      ];
  let prev = null;
  for (let lap = 1; lap <= (+o.laps || 1); lap++) {
    for (const [x, z] of TOUR) {
      await b.eval(`(game.teleport(${x}, undefined, ${z}), 1)`);
      await b.sleep(WAIT);
    }
    await b.send('HeapProfiler.collectGarbage');
    const hu = (await b.send('Runtime.getHeapUsage')).result;
    console.log(
      'lap',
      lap,
      'abMB',
      Math.round(hu.backingStorageSize / 1048576),
      'v8MB',
      Math.round(hu.usedSize / 1048576),
    );
    const r = JSON.parse(await b.eval('window.__abCensus()'));
    console.log(
      'tracked (>= 1 MB buffers) MB',
      r.trackedMB,
      'wasm MB',
      r.wasmMB,
    );
    if (!prev) {
      for (const [mb, n, s] of r.top)
        console.log(
          String(mb).padStart(6),
          String(n).padStart(5),
          s.slice(0, 260),
        );
    } else {
      const was = new Map(prev.top.map(([mb, , s]) => [s, mb]));
      for (const [mb, n, s] of r.top) {
        const d = mb - (was.get(s) || 0);
        if (d >= 8)
          console.log(
            ' grew',
            String(d).padStart(5),
            'now',
            mb,
            n,
            s.slice(0, 220),
          );
      }
    }
    prev = r;
  }
});
