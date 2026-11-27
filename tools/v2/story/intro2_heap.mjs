#!/usr/bin/env node
// Intro v2 memory probe: where does the JS heap go during a stretch of the intro? Boots the game, skips to --from,
// plays with the e2e driver's auto-play (intro2_play.mjs logic is not reused: this one only teleports a little) and
// samples live allocations (CDP HeapProfiler sampling) until --until seconds or the heap passes --limit MB. Prints
// the heap curve and the top allocation sites by live size (function, file:line).
//   perl -e 'alarm shift; exec @ARGV' 900 node tools/v2/story/intro2_heap.mjs --from intro2.switchNico --until 300
//   --web <build dir>   a production build instead of the dev server (names are minified there)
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
const FROM = o.from || 'intro2.switchNico';
const UNTIL = +(o.until || 240);
const LIMIT = +(o.limit || 3500);
const OUT = path.resolve(o.out || 'docs/v2/reports/intro2-heap.json');

// the same skip-ahead as intro2_play.mjs, then a light auto-play: cutscenes skipped after 3 s, steps advanced with
// ctx.next() after 6 s (no teleport storms: this measures the missions, not the streaming of a leapfrogging boat)
const PLAY = `(() => {
  window.__hp = { t: 0 };
  return 1;
})()`;
const TICK = `(() => {
  const S = game.story;
  const cs = S.cutscenes.active;
  if (cs) { if (cs.t > 3) cs.skipped = true; return 'cs ' + cs.id; }
  const r = S.active;
  if (!r) return 'idle';
  if (r.starting || r.ending) return 'starting ' + r.def.id;
  const key = r.def.id + '#' + r.index;
  if (window.__hp.key !== key) { window.__hp.key = key; window.__hp.t = 0; }
  window.__hp.t += 1;
  if (window.__hp.t > 6) { window.__hp.t = -1e9; try { r.ctx.next(); } catch (e) {} }
  return key;
})()`;

const TRACE = `(() => {
  const mark = (m) => console.warn('[i2dbg] ' + m + ' heap ' + Math.round(performance.memory.usedJSHeapSize / 1e6));
  const wrap = (obj, name, label) => {
    const f = obj?.[name];
    if (typeof f !== 'function' || f.__i2) return;
    const w = function (...a) {
      mark(label + ' >');
      let r;
      try { r = f.apply(this, a); } catch (e) { mark(label + ' threw ' + e); throw e; }
      if (r && typeof r.then === 'function') r.then(() => mark(label + ' <'), (e) => mark(label + ' rejected ' + e));
      else mark(label + ' <');
      return r;
    };
    w.__i2 = true;
    obj[name] = w;
  };
  for (const k of Object.keys(game.save || {})) wrap(game.save, k, 'save.' + k);
  wrap(game.passed, 'play', 'passed.play');
  for (const d of game.story.missions.values()) {
    if (!d.id.startsWith('intro2.')) continue;
    wrap(d, 'setup', d.id + '.setup');
    d.steps.forEach((st, i) => {
      wrap(st, 'enter', d.id + '#' + i + '.enter');
      wrap(st, 'exit', d.id + '#' + i + '.exit');
    });
  }
  const emit = game.emit;
  game.emit = function (ev, d) {
    if (/^(mission|cutscene):/.test(ev)) mark('emit ' + ev + ' ' + (d?.id || ''));
    return emit.apply(this, arguments);
  };
  // the running mission's cleanup, every time a run starts
  const S = game.story;
  setInterval(() => {
    const r = S.active;
    if (r && r.ctx && !r.ctx._cleanup.__i2) wrap(r.ctx, '_cleanup', r.def.id + '.cleanup');
  }, 50);
  // a frame clock: how long since the last frame (a stuck frame shows here)
  let last = performance.now();
  game.updaters.push(() => {
    const now = performance.now();
    if (now - last > 1500) mark('long frame ' + Math.round(now - last) + ' ms');
    last = now;
  });
  return 1;
})()`;
const UMARKS = `(() => {
  const wrapList = (list, tag) => {
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (typeof f !== 'function' || f.__u) continue;
      const src = f.name || String(f).replace(/\\s+/g, ' ').slice(0, 160);
      const name = tag + i + ' ' + src;
      const w = function () {
        console.debug('[i2u] ' + name);
        return f.apply(this, arguments);
      };
      w.__u = true;
      list[i] = w;
    }
  };
  setInterval(() => {
    wrapList(game.updaters, 'u');
    wrapList(game.fixedHooks || [], 'f');
  }, 500);
  const R = game.renderer;
  const render = R.render;
  R.render = function (sc, cam) {
    console.debug('[i2u] render ' + (sc?.name || sc?.type || ''));
    return render.apply(this, arguments);
  };
  return 1;
})()`;
const heapMB = `Math.round(performance.memory.usedJSHeapSize / 1e6)`;

// --v8log <file>: V8's own tick log (vm state per sample: JS / GC / external / compiler) written by the profiler
// thread, so it keeps going while the page's main thread is stuck (needs the renderer sandbox off to write the file)
const extraArgs = o.v8log
  ? [
      '--no-sandbox',
      `--js-flags=--prof --no-logfile-per-isolate --logfile=${path.resolve(String(o.v8log))}`,
    ]
  : [];
await withBrowser(
  { width: 1280, height: 720, maxSeconds: UNTIL + 900, extraArgs },
  async (b) => {
    const T0 = Date.now();
    const lg = (m) =>
      console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
    await b.goto(
      (o.url || 'http://127.0.0.1:5200/') + '?mute&intro=1' + (o.q || ''),
    );
    await b.waitFor(GAME_READY, 600);
    await startGame(b);
    lg(
      'started, heap ' +
        (await b.eval(heapMB)) +
        ' MB, limit ' +
        (await b.eval('Math.round(performance.memory.jsHeapSizeLimit / 1e6)')) +
        ' MB',
    );
    // --spot x,z: no mission at all; the player in a boat at that spot on the water (is a hang the place or the story?)
    if (o.spot) {
      const [sx, sz] = String(o.spot).split(',').map(Number);
      await b.eval(`(() => {
      game.story.quitMission();
      game.teleport(${sx} + 1.5, null, ${sz}, -2.6);
      if (${!o.noboat}) {
        const b = game.boatSystem.spawn('console', { x: ${sx}, z: ${sz} }, -2.6, {});
        game.enterVehicle(b);
      }
      return 1;
    })()`);
      b.on((method, params) => {
        if (method !== 'Runtime.consoleAPICalled') return;
        const txt = (params.args || [])
          .map((a) => a.value ?? a.description ?? '')
          .join(' ');
        if (txt.includes('[i2dbg]') && !txt.includes('save.')) lg(txt);
      });
      await b.eval(TRACE);
      // --umarks: a console mark before every updater / fixed hook / render call; on a hang the last marks name the
      // call that never returned
      const umarks = [];
      if (o.umarks) {
        b.on((method, params) => {
          if (method !== 'Runtime.consoleAPICalled' || params.type !== 'debug')
            return;
          const txt = String(params.args?.[0]?.value ?? '');
          if (!txt.startsWith('[i2u]')) return;
          umarks.push(txt);
          if (umarks.length > 400) umarks.splice(0, 200);
        });
        await b.eval(UMARKS);
      }
      globalThis.__umarks = umarks;
      await b.send('HeapProfiler.enable');
      await b.send('HeapProfiler.startSampling', {
        samplingInterval: 64 * 1024,
      });
      for (let s = 0; s < UNTIL; s += 5) {
        await b.sleep(5000);
        const h = await Promise.race([
          b.eval(heapMB),
          b.sleep(30000).then(() => null),
        ]);
        if (h === null) {
          lg('spot: HUNG (no answer in 30 s)');
          if (umarks.length) lg('last marks:\n' + umarks.slice(-40).join('\n'));
          return;
        }
        const u = (
          await Promise.race([
            b.send('Runtime.getHeapUsage'),
            b.sleep(20000).then(() => ({})),
          ])
        ).result;
        const mb = (v) => (v == null ? '?' : Math.round(v / 1e6));
        lg(
          `spot: heap ${h} MB, total ${mb(u?.totalSize)}, embedder ${mb(u?.embedderHeapUsedSize)}, ` +
            `array buffers ${mb(u?.backingStorageSize)} MB, aircraft ${await b.eval('game.air?.list?.length ?? -1')}`,
        );
        if (h > LIMIT) break;
      }
      await dumpProfile(b, { spot: o.spot });
      return;
    }
    await b.eval(`(async () => {
    game.story.quitMission();
    game.story.state.reset();
    for (const id of game.story.intro) { if (id === ${JSON.stringify(FROM)}) break; await game.story.skipMission(id, { save: false, teleport: false }); }
    return 1;
  })()`);
    await b.eval(PLAY);
    // --trace: console marks around the pass / start sequence (cleanup, save, mission setup and steps), printed as
    // they arrive, so a page that stops answering still shows the last thing it did
    if (o.trace) {
      b.on((method, params) => {
        if (method !== 'Runtime.consoleAPICalled') return;
        const txt = (params.args || [])
          .map((a) => a.value ?? a.description ?? '')
          .join(' ');
        if (txt.includes('[i2dbg]')) lg(txt);
      });
      await b.eval(TRACE);
    }
    await b.send('HeapProfiler.enable');
    await b.send('HeapProfiler.collectGarbage');
    lg('before the mission, heap after GC ' + (await b.eval(heapMB)));
    await b.send('HeapProfiler.startSampling', {
      samplingInterval: 128 * 1024,
    });
    await b.eval(
      `game.story.startMission(${JSON.stringify(FROM)}, { from: 'play' }); 1`,
    );
    const curve = [];
    for (let s = 0; s < UNTIL; s += 2) {
      await b.sleep(2000);
      const st = await b.eval(TICK);
      const h = await b.eval(heapMB);
      curve.push({ s, h, st });
      if (s % 10 === 0) lg(`heap ${h} MB  ${st}`);
      if (h > LIMIT) {
        lg('heap limit reached');
        break;
      }
    }
    await dumpProfile(b, { from: FROM, curve });
  },
);

// live allocations since sampling started, by site and by file -> OUT, top lines printed
async function dumpProfile(b, extra) {
  const resp = await b.send('HeapProfiler.getSamplingProfile');
  const prof = resp.result?.profile;
  if (!prof) {
    console.log('no profile', JSON.stringify(resp).slice(0, 300));
    return;
  }
  await b.send('HeapProfiler.stopSampling');
  // live size per allocation site (self), and per file
  const sites = new Map();
  const files = new Map();
  (function walk(n) {
    const f = n.callFrame;
    const file = String(f.url || '')
      .split('/')
      .slice(-2)
      .join('/')
      .replace(/\?.*$/, '');
    const key = `${f.functionName || '(anon)'} ${file}:${f.lineNumber + 1}`;
    sites.set(key, (sites.get(key) || 0) + n.selfSize);
    files.set(file, (files.get(file) || 0) + n.selfSize);
    for (const c of n.children || []) walk(c);
  })(prof.head);
  const top = (m, n) =>
    [...m.entries()]
      .sort((x, y) => y[1] - x[1])
      .slice(0, n)
      .map(([k, v]) => [k, Math.round(v / 1e6)]);
  const out = { ...extra, topSites: top(sites, 60), topFiles: top(files, 40) };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log('top files (MB live, sampled):');
  for (const [k, v] of out.topFiles.slice(0, 25))
    console.log(String(v).padStart(6), k);
  console.log('top sites:');
  for (const [k, v] of out.topSites.slice(0, 30))
    console.log(String(v).padStart(6), k);
}
