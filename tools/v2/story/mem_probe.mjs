#!/usr/bin/env node
// Where do the array buffers go? (Nov 25: usedJSHeapSize ~3 GB at the title screen, of which ~2.7 GB is ArrayBuffer
// backing store, the V8 heap itself ~0.3 GB.) Boots the game and splits the array-buffer memory into: WebAssembly
// memories (Rapier), geometry attribute / index arrays reachable from the scene, texture data on the CPU side, audio,
// and the rest. Every ArrayBuffer made during boot is also tallied by the stack that made it (top sites by bytes).
//   node tools/v2/story/mem_probe.mjs --port 5219 [--q '&foo=1'] [--out docs/v2/reports/mem-probe.json]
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
const OUT = path.resolve(String(o.out || 'docs/v2/reports/mem-probe.json'));

// installed before the page's own scripts: WebAssembly memories are kept, and large typed arrays are tallied by the
// first app frame of the stack that allocated them (a FinalizationRegistry takes freed ones off again)
const HOOK = `(() => {
  const MIN_BYTES = ${Number(o.min || 256 * 1024)};
  const mems = (window.__wasmMems = []);
  const keep = (r) => {
    try {
      const inst = r && (r.instance || r);
      for (const v of Object.values((inst && inst.exports) || {})) {
        if (v instanceof WebAssembly.Memory) mems.push(v);
      }
    } catch (e) {}
    return r;
  };
  const inst = WebAssembly.instantiate;
  WebAssembly.instantiate = function () {
    return inst.apply(this, arguments).then(keep);
  };
  const instS = WebAssembly.instantiateStreaming;
  if (instS) {
    WebAssembly.instantiateStreaming = function () {
      return instS.apply(this, arguments).then(keep);
    };
  }
  const sites = (window.__abSites = new Map());
  const reg = new FinalizationRegistry(([k, n]) => {
    const s = sites.get(k);
    if (s) {
      s.bytes -= n;
      s.count--;
    }
  });
  const site = () => {
    const st = String(new Error().stack || '').split('\\n').slice(3);
    const app = st.filter((l) => /\\/src\\//.test(l)).slice(0, 2);
    const top = app.length ? app : st.slice(0, 2);
    return top
      .map((l) => l.trim().replace(/^at /, '').replace(/https?:\\/\\/[^/]+\\//, '').replace(/\\?[^:)]*/, ''))
      .join(' < ');
  };
  const note = (buf, n) => {
    if (n < MIN_BYTES) return;
    const k = site();
    const s = sites.get(k) || { bytes: 0, count: 0 };
    s.bytes += n;
    s.count++;
    sites.set(k, s);
    reg.register(buf, [k, n]);
  };
  // fetched bytes (by file type and folder), buffers that arrive from workers (by worker script), decoded audio
  const byKey = (k, buf, n) => {
    if (!buf || n < 64 * 1024) return;
    const s = sites.get(k) || { bytes: 0, count: 0 };
    s.bytes += n;
    s.count++;
    sites.set(k, s);
    reg.register(buf, [k, n]);
  };
  const ra = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = function () {
    const u = String(this.url || '').replace(/^https?:\\/\\/[^/]+\\//, '').replace(/\\?.*$/, '');
    const parts = u.split('/');
    const ext = (u.match(/\\.(\\w+)$/) || [])[1] || '?';
    const k = 'fetch .' + ext + ' ' + parts.slice(0, Math.min(4, parts.length - 1)).join('/');
    return ra.call(this).then((b) => {
      byKey(k, b, b.byteLength);
      return b;
    });
  };
  const walk = (k, v, depth, seen) => {
    if (!v || typeof v !== 'object' || depth > 5 || seen.has(v)) return;
    seen.add(v);
    if (v instanceof AB0) {
      byKey(k, v, v.byteLength);
      return;
    }
    if (ArrayBuffer.isView(v)) {
      if (!seen.has(v.buffer)) {
        seen.add(v.buffer);
        byKey(k, v.buffer, v.buffer.byteLength);
      }
      return;
    }
    if (Array.isArray(v)) {
      for (let i = 0; i < Math.min(v.length, 5000); i++) walk(k, v[i], depth + 1, seen);
      return;
    }
    for (const x of Object.values(v)) walk(k, x, depth + 1, seen);
  };
  const W = window.Worker;
  window.Worker = function (url, opts) {
    const w = new W(url, opts);
    const k = 'worker ' + String(url).replace(/^https?:\\/\\/[^/]+\\//, '').replace(/\\?.*$/, '');
    w.addEventListener('message', (e) => walk(k, e.data, 0, new WeakSet()));
    return w;
  };
  window.Worker.prototype = W.prototype;
  const AB0 = window.ArrayBuffer;
  const AB = window.ArrayBuffer;
  const P = new Proxy(AB, {
    construct(t, a, nt) {
      const b = Reflect.construct(t, a, nt);
      note(b, b.byteLength);
      return b;
    },
  });
  window.ArrayBuffer = P;
  for (const T of [Float32Array, Uint32Array, Uint16Array, Int32Array, Uint8Array, Int16Array, Float64Array, Int8Array, Uint8ClampedArray]) {
    const name = T.name;
    window[name] = new Proxy(T, {
      construct(t, a, nt) {
        const r = Reflect.construct(t, a, nt);
        if (!(a[0] instanceof AB) && !(a[0] && a[0].buffer instanceof AB && a.length > 1)) note(r.buffer, r.byteLength);
        return r;
      },
    });
  }
})();`;

const PROBE = `(() => {
  const MB = (n) => Math.round(n / 1e6);
  const seen = new Set();
  const take = (a) => {
    const b = a && a.buffer;
    if (!b || seen.has(b)) return 0;
    seen.add(b);
    return b.byteLength;
  };
  const out = {};
  out.wasm = (window.__wasmMems || []).map((m) => MB(m.buffer.byteLength));
  let geo = 0;
  let inst = 0;
  let tex = 0;
  const texSeen = new Set();
  const geos = new Set();
  const texOne = (t) => {
    if (!t || texSeen.has(t)) return;
    texSeen.add(t);
    const im = t.image;
    if (im && im.data) tex += take(im.data);
    for (const m of t.mipmaps || []) if (m && m.data) tex += take(m.data);
    if (Array.isArray(im)) for (const f of im) if (f && f.data) tex += take(f.data);
  };
  game.scene.traverse((o) => {
    const g = o.geometry;
    if (g && !geos.has(g)) {
      geos.add(g);
      for (const k in g.attributes) {
        const at = g.attributes[k];
        geo += take(at.array || (at.data && at.data.array));
      }
      if (g.index) geo += take(g.index.array);
      for (const k in g.morphAttributes || {}) for (const at of g.morphAttributes[k]) geo += take(at.array);
    }
    if (o.isInstancedMesh) {
      inst += take(o.instanceMatrix && o.instanceMatrix.array);
      inst += take(o.instanceColor && o.instanceColor.array);
    }
    if (o.isBatchedMesh) {
      inst += take(o._matricesTexture && o._matricesTexture.image.data);
    }
    const mats = [].concat(o.material || []);
    for (const m of mats) for (const k in m) if (m[k] && m[k].isTexture) texOne(m[k]);
  });
  out.sceneGeometryMB = MB(geo);
  out.sceneGeometries = geos.size;
  out.instancesMB = MB(inst);
  out.textureCpuMB = MB(tex);
  out.textures = texSeen.size;
  out.heapMB = MB(performance.memory.usedJSHeapSize);
  out.sites = [...(window.__abSites || new Map()).entries()]
    .sort((a, b) => b[1].bytes - a[1].bytes)
    .slice(0, 40)
    .map(([k, v]) => [MB(v.bytes), v.count, k]);
  return JSON.stringify(out);
})()`;

await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });
  await b.goto(`http://127.0.0.1:${PORT}/?mute` + (o.q || ''));
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.sleep(Number(o.wait || 10) * 1000);
  await b.send('HeapProfiler.enable');
  await b.send('HeapProfiler.collectGarbage');
  await b.sleep(2000);
  const usage = (await b.send('Runtime.getHeapUsage')).result || {};
  const r = JSON.parse(await b.eval(PROBE));
  r.usageMB = Object.fromEntries(
    Object.entries(usage).map(([k, v]) => [k, Math.round(v / 1e6)]),
  );
  r.errors = b.errors.slice(0, 10);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(r, null, 1));
  console.log(JSON.stringify({ ...r, sites: undefined }, null, 1));
  for (const s of r.sites)
    console.log(String(s[0]).padStart(6), String(s[1]).padStart(5), s[2]);
});
