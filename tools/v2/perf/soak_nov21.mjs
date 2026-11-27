#!/usr/bin/env node
// Crash soak (Nov 21, after the desktop app died during the payday-loans robbery). One browser session that plays:
//   1. the intro story from intro2.opening through intro2.counselor2 (prison, counselor, the payday robbery, the
//      rooftop escape, the arrest), auto-played: cutscenes skipped after a few seconds, steps advanced with ctx.next();
//   2. interiors: teleports into and out of a ring of stores, two laps (lap 2 growing over lap 1 = a leak);
//   3. a drive (sedan, held W, a few hops across the city);
//   4. a 3-star chase;
//   5. the same intro missions again (a second robbery run must not add programs, textures or geometries).
// Every 10 s it samples the JS heap, renderer.info (geometries, textures, programs, calls), live lights in the scene,
// scene objects, decoded audio buffer bytes still alive, the shader gate, frame stalls and WebGL context loss; every
// 60 s the GPU / renderer process footprint (vmmap). Writes docs/v2/reports/soak-<set>.json.
//   node tools/v2/perf/soak_nov21.mjs [--set before] [--minutes 20] [--q "&foo=1"]
import fs from 'node:fs';
import os from 'node:os';
import { execSync } from 'node:child_process';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    o[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
// --plan "before:10:&gpujanitor=0,after:20:" runs several soaks back to back in ONE browser session (one slot wait);
// otherwise one run named --set for --minutes with --q
const PLAN = (o.plan ? String(o.plan) : `${o.set || 'run'}:${o.minutes || 20}:${o.q || ''}`)
  .split(',')
  .map((x) => {
    const [set, min, ...q] = x.split(':');
    return { set, minutes: +min, q: q.join(':') };
  });
let SET = PLAN[0].set;
let MINUTES = PLAN[0].minutes;
const TOTAL_MIN = PLAN.reduce((a, p) => a + p.minutes, 0);
const T_START = Date.now();
let OUT = `docs/v2/reports/soak-${SET}.json`;

// this run's Chrome: the browser process this node process spawned (its --user-data-dir names the renderer / GPU children)
let profName = null;
function myProfile() {
  if (profName) return profName;
  try {
    const ps = execSync('ps -axo pid=,ppid=,command=', { encoding: 'utf8', maxBuffer: 32e6 });
    for (const line of ps.split('\n')) {
      const m = line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/);
      if (!m || +m[2] !== process.pid || !/Google Chrome/.test(m[3])) continue;
      const d = m[3].match(/--user-data-dir=(\S+)/);
      if (d) profName = d[1].split('/').pop();
    }
  } catch (e) {
    /* none */
  }
  return profName;
}
function footprints() {
  const out = {};
  const prof = myProfile();
  if (!prof) return out;
  const ps = execSync('ps -axo pid,command', { encoding: 'utf8', maxBuffer: 32e6 });
  for (const line of ps.split('\n')) {
    if (!line.includes(prof)) continue;
    const ty = (line.match(/--type=(gpu-process|renderer)/) || [])[1];
    if (!ty || /--extension-process/.test(line)) continue;
    const pid = +line.trim().split(/\s+/)[0];
    try {
      const vm = execSync(`vmmap --summary ${pid} 2>/dev/null | grep -E 'Physical footprint:'`, {
        encoding: 'utf8',
      });
      const f = vm.match(/Physical footprint:\s+([\d.]+)([GMK])/);
      if (f) {
        const scale = f[2] === 'G' ? 1024 : f[2] === 'K' ? 1 / 1024 : 1;
        const key = ty === 'gpu-process' ? 'gpuMB' : 'renMB';
        out[key] = Math.max(out[key] || 0, Math.round(+f[1] * scale));
      }
    } catch (e) {
      /* gone */
    }
  }
  return out;
}

// before any page script: count decoded audio still alive, WebGL context loss, long frames
const PRELOAD = `(() => {
  const S = (window.__soak = { audioLive: 0, audioBytes: 0, audioDecoded: 0, lost: 0, restored: 0, stalls: 0, worstFrame: 0 });
  const reg = new FinalizationRegistry((n) => { S.audioLive--; S.audioBytes -= n; });
  const BAC = window.BaseAudioContext || window.AudioContext;
  const dec = BAC.prototype.decodeAudioData;
  BAC.prototype.decodeAudioData = function (ab, ok, bad) {
    const track = (buf) => {
      if (buf) { const n = buf.length * buf.numberOfChannels * 4; S.audioLive++; S.audioBytes += n; S.audioDecoded++; reg.register(buf, n); }
      return buf;
    };
    const p = dec.call(this, ab, ok && ((b) => ok(track(b))), bad);
    return p && p.then ? p.then((b) => (ok ? b : track(b))) : p;
  };
  addEventListener('webglcontextlost', () => S.lost++, true);
  addEventListener('webglcontextrestored', () => S.restored++, true);
  let last = 0;
  const raf = (t) => { if (last) { const d = t - last; if (d > 250) S.stalls++; if (d > S.worstFrame) S.worstFrame = d; } last = t; requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
})();`;

const SAMPLE = `(() => {
  const r = game.renderer, ri = r.info, S = window.__soak;
  let lights = 0, shadowLights = 0, objs = 0;
  game.scene.traverseVisible((o) => { objs++; if (o.isLight && !o.isAmbientLight && !o.isHemisphereLight && o.intensity > 0) { lights++; if (o.castShadow) shadowLights++; } });
  const sg = game.shaderGate || {};
  const s = {
    heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576),
    geo: ri.memory.geometries, tex: ri.memory.textures, programs: ri.programs ? ri.programs.length : null,
    calls: ri.render.calls, lights, shadowLights, objs,
    audioLive: S.audioLive, audioMB: Math.round(S.audioBytes / 1048576), audioDecoded: S.audioDecoded,
    lost: S.lost, stalls: S.stalls, worstFrame: Math.round(S.worstFrame),
    gateCompiled: sg.compiled, gateSkipped: sg.skipped,
    fps: Math.round(game.perf?.fps || 0),
    mission: game.story?.active?.def?.id || null,
    inside: game.interiors?.current?.name || null,
    ctxLost: r.getContext().isContextLost(),
  };
  S.worstFrame = 0;
  return JSON.stringify(s);
})()`;

// shader programs by material type / name and which interior / mission defines they carry
const CENSUS = `(() => {
  const ps = game.renderer.info.programs || [];
  const by = {};
  for (const p of ps) {
    const k = (p.name || '?') + (p.cacheKey.includes('ibk4') ? ' [interior]' : '') + (p.cacheKey.includes('gore') ? ' [gore]' : '');
    by[k] = (by[k] || 0) + 1;
  }
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 25);
  // keys that differ only in the light / shadow counts (a light count change recompiles everything)
  return JSON.stringify({ n: ps.length, top, gj: game.gpuJanitor ? { ...game.gpuJanitor, scan: undefined } : null, lb: game.lightBudget || null, tj: game.texJanitor ? { onGpu: game.texJanitor.onGpu, freed: game.texJanitor.freed } : null });
})()`;

const TICK = `(() => {
  const S = game.story;
  const cs = S.cutscenes.active;
  if (cs) { if (cs.t > 4) cs.skipped = true; return 'cs ' + cs.id; }
  const r = S.active;
  if (!r) return 'idle';
  if (r.starting || r.ending) return 'starting ' + r.def.id;
  window.__hp = window.__hp || { t: 0 };
  const key = r.def.id + '#' + r.index;
  if (window.__hp.key !== key) { window.__hp.key = key; window.__hp.t = 0; }
  window.__hp.t += 1;
  if (window.__hp.t > 8) { window.__hp.t = -1e9; try { r.ctx.next(); } catch (e) {} }
  return key;
})()`;

let report = { set: SET, samples: [], phases: [], errors: [] };
const save = () => {
  fs.mkdirSync('docs/v2/reports', { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
};

await withBrowser({ width: 1280, height: 720, maxSeconds: TOTAL_MIN * 60 + 600 + PLAN.length * 600 }, async (b) => {
 await b.send('Page.addScriptToEvaluateOnNewDocument', { source: PRELOAD });
 for (const step of PLAN) {
  SET = step.set;
  MINUTES = step.minutes;
  OUT = `docs/v2/reports/soak-${SET}.json`;
  report = { set: SET, q: step.q, samples: [], phases: [], errors: [] };
  const err0 = b.errors.length;
  const T0 = Date.now();
  const el = () => Math.round((Date.now() - T0) / 1000);
  const lg = (m) => console.log(`[soak ${el()}s] ${m}`);
  let phase = 'boot';
  let lastFoot = 0;
  const sample = async () => {
    const raw = await Promise.race([b.eval(SAMPLE, 30000).catch(() => null), b.sleep(30000).then(() => null)]);
    if (!raw) {
      lg('NO ANSWER (hung?)');
      report.samples.push({ t: el(), phase, hung: true });
      return null;
    }
    const s = { t: el(), phase, ...JSON.parse(raw) };
    if (Date.now() - lastFoot > 60000) {
      Object.assign(s, footprints());
      lastFoot = Date.now();
    }
    report.samples.push(s);
    lg(
      `${phase} heap ${s.heapMB} geo ${s.geo} tex ${s.tex} prog ${s.programs} lights ${s.lights}/${s.shadowLights} objs ${s.objs} audio ${s.audioLive}/${s.audioMB}MB stalls ${s.stalls} worst ${s.worstFrame} ${s.gpuMB ? 'gpu ' + s.gpuMB + ' ren ' + s.renMB : ''} ${s.mission || ''} ${s.inside || ''}`,
    );
    save();
    return s;
  };
  const deadline = T0 + MINUTES * 60 * 1000;
  const left = () => deadline - Date.now();
  const mark = (name) => {
    phase = name;
    report.phases.push({ name, t: el() });
    lg('== ' + name);
  };

  await b.goto('http://127.0.0.1:5200/?mute&intro=1&newgame&nosave' + step.q);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await sample();

  const playIntro = async (label, maxMs) => {
    mark(label);
    // a fresh intro each pass (the second pass replays the same missions: anything it adds over the first is a leak)
    await b.eval(`(() => { game.story.quitMission(); const d = game.story.state.done; for (const k in d) if (k.startsWith('intro2.')) delete d[k]; setTimeout(() => game.story.startMission('intro2.opening'), 500); return 1; })()`);
    const t0 = Date.now();
    let lastS = 0,
      idle = 0,
      begun = false;
    while (Date.now() - t0 < maxMs && left() > 0) {
      // the start can be swallowed (a save resuming, the title flow): start it again after a few idle seconds
      if (idle > 6 && !begun) {
        idle = 0;
        await b.eval(`(() => { if (!game.story.active) game.story.startMission('intro2.opening'); return 1; })()`).catch(() => 0);
      }
      const st = await Promise.race([b.eval(TICK, 20000).catch(() => 'err'), b.sleep(20000).then(() => 'hung')]);
      if (/^(intro2\.switchNico|cs intro2\.switchNico|starting intro2\.switchNico)/.test(st)) break;
      idle = st === 'idle' ? idle + 1 : 0;
      if (st !== 'idle' && st !== 'err' && st !== 'hung') begun = true;
      if (Date.now() - lastS > 10000) {
        lastS = Date.now();
        await sample();
      }
      await b.sleep(1000);
    }
    await b.eval(`(() => { game.story.quitMission(); return 1; })()`).catch(() => 0);
    const c = await b.eval(CENSUS).catch(() => null);
    if (c) {
      (report.census ||= []).push({ t: el(), phase: label, ...JSON.parse(c) });
      lg('census ' + c.slice(0, 900));
    }
  };

  // 1. the intro story (prison, robbery, escape, arrest)
  await playIntro('intro1', Math.min(9 * 60e3, left() * 0.4));

  // 2. interiors, two laps
  const stores = JSON.parse(
    await b.eval(`JSON.stringify((game.interiors?.list || []).filter((s) => s.center).map((s) => [s.name, s.center.x, s.center.z]).sort((a, b) => Math.hypot(a[1] - 407, a[2] + 110) - Math.hypot(b[1] - 407, b[2] + 110)).slice(0, 8))`),
  );
  for (let lap = 1; lap <= 2 && left() > 0; lap++) {
    mark('interiors' + lap);
    for (const [name, x, z] of stores) {
      if (left() <= 0) break;
      await b.eval(`(() => { game.teleport(${x}, null, ${z}); return 1; })()`);
      await b.sleep(9000);
      await sample();
      await b.eval(`(() => { game.teleport(${x} + 60, null, ${z} + 60); return 1; })()`);
      await b.sleep(5000);
    }
    await sample();
  }

  // 3. a drive
  if (left() > 0) {
    mark('drive');
    await b.eval(`(() => { const T = game.THREE || window.THREE; const p = game.player.position; const h = 0;
      game.teleport(407, null, -110);
      return 1; })()`);
    await b.sleep(3000);
    await b.eval(`(() => { const p = game.player.position; const V = p.clone(); V.x += 4;
      const v = game.vehicles.spawn('sedan', V, 0, { snap: true }); window.__soakCar = v; if (v) { v.ai = null; v.parked = false; game.enterVehicle?.(v); } return !!v; })()`);
    await b.key('KeyW', true, 'w');
    for (const [x, z] of [[407, -110], [308, -1452], [2332, -660], [0, 1760], [-660, -55]]) {
      if (left() <= 0) break;
      await b.sleep(12000);
      await sample();
      await b.eval(`(() => { const v = window.__soakCar; if (v && v.body) { const y = (game.city.groundHeightAt?.(${x}, ${z}) || 0) + 1; v.body.setTranslation({ x: ${x}, y, z: ${z} }, true); v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); } else game.teleport(${x}, null, ${z}); return 1; })()`);
    }
    await b.key('KeyW', false, 'w');
  }

  // 4. a chase
  if (left() > 0) {
    mark('chase');
    await b.eval(`(() => { try { game.dev?.setPoliceLock?.(false, true); } catch (e) {} game.wanted.set(3, game.player.position, { visual: true }); return game.wanted.level; })()`);
    await b.key('KeyW', true, 'w');
    for (let i = 0; i < 6 && left() > 0; i++) {
      await b.sleep(10000);
      await sample();
    }
    await b.key('KeyW', false, 'w');
    await b.eval(`(() => { game.wanted.clear('soak'); return 1; })()`).catch(() => 0);
  }

  // 5. the intro again, until the time is up
  if (left() > 60e3) await playIntro('intro2', left() - 20e3);
  mark('end');
  await b.sleep(5000);
  await sample();
  const c = await b.eval(CENSUS).catch(() => null);
  if (c) {
    (report.census ||= []).push({ t: el(), phase: 'end', ...JSON.parse(c) });
    lg('census ' + c.slice(0, 900));
  }
  const errs = b.errors.slice(err0);
  report.errors = errs.slice(0, 80);
  report.errorCount = errs.length;
  save();
  lg(`done ${SET}, ${errs.length} console errors`);
  for (const e of errs.slice(0, 15)) lg('  ' + String(e).slice(0, 240));
 }
});
