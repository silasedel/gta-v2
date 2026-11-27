#!/usr/bin/env node
// Everglades frame-time probe (Nov 21): an airboat run down a glades waterway with the chase camera, sampled every
// 2 s (frame ms median / p95, draw calls, triangles, programs, CPU systems, GPU timer), then the per-system A/B of
// tools/v2/everglades/nov20/helpers.js (cypress, oaks, moss, ferns, snags, wildlife, flocks, water SSR, shadows off).
//   node tools/v2/perf/glades_nov21.mjs [--set before] [--q "&foo=1"] [--secs 40]
import fs from 'node:fs';
fs.mkdirSync('docs/v2/shots/perf_nov21', { recursive: true });
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++)
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    o[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
const SECS = +(o.secs || 40);
// --plan "before:&glopt=0,after:" = several runs in one browser session (A/B by URL flags), else --set / --q
const PLAN = (o.plan ? String(o.plan) : `${o.set || 'run'}:${o.q || ''}`).split(',').map((x) => {
  const [set, ...q] = x.split(':');
  return { set, q: q.join(':') };
});

const WINDOW = `(async () => {
  const ts = []; let last = performance.now(); const t0 = last;
  await new Promise((res) => { (function f() { const n = performance.now(); ts.push(n - last); last = n; if (n - t0 < 1800) requestAnimationFrame(f); else res(); })(); });
  ts.shift(); ts.sort((a, b) => a - b);
  const r = game.renderer.info;
  const sa = game.perf?.sysAvg || {};
  return JSON.stringify({
    med: +ts[Math.floor(ts.length / 2)].toFixed(1), p95: +ts[Math.floor(ts.length * 0.95)].toFixed(1),
    calls: r.render.calls, tris: Math.round(r.render.triangles / 1000), programs: r.programs.length,
    gpu: game.gpuFrameMs != null ? +game.gpuFrameMs.toFixed(1) : null,
    cpu: Object.entries(sa).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => k + ':' + (+v).toFixed(1)).join(' '),
    gl: game.everglades?.stats?.().ms,
    ts: ts.map((x) => +x.toFixed(1)),
  });
})()`;

await withBrowser({ width: 1280, height: 720, maxSeconds: (SECS + 400) * PLAN.length + 300 }, async (b) => {
 for (const step of PLAN) {
  const SET = step.set;
  const OUT = `docs/v2/reports/glades-${SET}.json`;
  const report = { set: SET, q: step.q, run: [], profiles: [] };
  const err0 = b.errors.length;
  const lg = (m) => console.log(`[glades ${SET}] ` + m);
  await b.goto('http://127.0.0.1:5200/?mute&perfhud=1' + step.q);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(fs.readFileSync('tools/v2/everglades/nov20/helpers.js', 'utf8'));
  const q = JSON.parse(
    await b.eval(`(async () => { game.setHour?.(11); game.teleport(-2300, null, -1000); await new Promise((r) => setTimeout(r, 6000)); const q = ${o.reach ? `(() => { const [x, z, h] = '${o.reach}'.split(',').map(Number); return { x, z, h }; })()` : 'findReach(-2300, -1000, 700)'}; return JSON.stringify(q); })()`),
  );
  lg('reach ' + JSON.stringify(q));
  if (o.static) {
    // fixed camera on the river (boat height), GPU timer + frame time per toggle, 3 s each, twice
    const ab = await b.eval(`(async () => {
      const q = ${JSON.stringify(q)};
      const fx = Math.sin(q.h), fz = Math.cos(q.h);
      const T = game.THREE, eye = new T.Vector3(q.x - fx * 8, 2.6, q.z - fz * 8), look = new T.Vector3(q.x + fx * 40, 1.2, q.z + fz * 40);
      game.player.script = { lock: true, fixed() { game.movePlayerTo(q.x, 30, q.z); } };
      game.cameraOverride = (dt, cam) => { cam.position.copy(eye); cam.lookAt(look); if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); } return true; };
      await new Promise((r) => setTimeout(r, 9000));
      const meas = async () => { const ts = []; let last = performance.now(); const t0 = last; const g = []; await new Promise((res) => { (function f() { const n = performance.now(); ts.push(n - last); last = n; if (game.gpuFrameMs != null) g.push(game.gpuFrameMs); if (n - t0 < 2500) requestAnimationFrame(f); else res(); })(); }); ts.shift(); ts.sort((a, b) => a - b); g.sort((a, b) => a - b); const r = game.renderer.info.render; return { ms: +ts[ts.length >> 1].toFixed(1), gpu: g.length ? +g[g.length >> 1].toFixed(1) : null, calls: r.calls, trisK: Math.round(r.triangles / 1000) }; };
      const objs = (re) => { const l = []; game.scene.traverse((o) => { if (re.test(o.name || '') && o.visible) l.push(o); }); return l; };
      const tests = {
        countryside: objs(/^countryside$/),
        cypModel1: objs(/^gl7CypModel1/),
        cypModel0: objs(/^gl7CypModel0/),
        cypCards: objs(/^gl7CypFar/),
        oaks: objs(/^gl7Oak/),
        moss: objs(/Moss|moss/),
        ferns: objs(/^gl7Fern/),
        snags: objs(/Snag|Knee|snag|knee/),
        wildlife: objs(/^gl7Wildlife|^gl7EgretFlocks/),
        dynShadow: [() => { const l = game.scene.getObjectByName('sun-dynamic-shadows'); l.userData.c0 = l.castShadow; l.castShadow = false; }, () => { const l = game.scene.getObjectByName('sun-dynamic-shadows'); l.castShadow = l.userData.c0; }],
        ssr: [() => (game.waterSSR = false), () => (game.waterSSR = undefined)],
      };
      // detail: countryside pools, far cars, ferns (triangles = geometry triangles x live instances)
      const det = { cs: {}, cars: [], fern: {} };
      const triOf = (o) => (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      const cp = game.camera.position;
      game.scene.traverseVisible((o) => {
        if (!o.isMesh || !o.geometry) return;
        const n = o.isInstancedMesh ? o.count : 1;
        if (/^cs:/.test(o.name)) det.cs[o.name] = [Math.round(triOf(o)), n, Math.round((triOf(o) * n) / 1000)];
        else if (o.parent?.name === 'car-far' || o.name === 'car-far') { const w = o.getWorldPosition(new T.Vector3()); det.cars.push([Math.round(triOf(o)), Math.round(w.distanceTo(cp))]); }
        else if (/^gl7Fern/.test(o.name)) det.fern[o.name] = [Math.round(triOf(o)), n];
      });
      det.cs = Object.entries(det.cs).sort((a, b) => b[1][2] - a[1][2]).slice(0, 25);
      det.cars.sort((a, b) => a[1] - b[1]);
      det.carTrisK = Math.round(det.cars.reduce((a, c) => a + c[0], 0) / 1000);
      const out = { det, base: [await meas()] };
      for (const [k, v] of Object.entries(tests)) {
        const fn = typeof v[0] === 'function';
        if (!fn && !v.length) { out[k] = 'none'; continue; }
        if (fn) v[0](); else for (const o of v) o.visible = false;
        await new Promise((r) => setTimeout(r, 400));
        out[k] = await meas();
        if (fn) v[1](); else for (const o of v) o.visible = true;
        await new Promise((r) => setTimeout(r, 400));
      }
      out.base.push(await meas());
      // biggest objects by triangles in view (full names)
      const big = {};
      game.scene.traverseVisible((o) => { if (!o.isMesh || !o.geometry) return; const g = o.geometry; const n = (g.index ? g.index.count : g.attributes.position?.count || 0) / 3 * (o.isInstancedMesh ? o.count : 1); if (n < 20000) return; const k = (o.name || '?') + '<' + (o.parent?.name || '') + '>'; big[k] = (big[k] || 0) + n; });
      out.big = Object.entries(big).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, v]) => k + ':' + Math.round(v / 1000) + 'k');
      return JSON.stringify(out);
    })()`);
    report.ab = JSON.parse(ab);
    await b.screenshot(`docs/v2/shots/perf_nov21/glades_${SET}.jpg`, { format: 'jpeg', quality: 85 }).catch(() => 0);
    lg('ab ' + ab);
    fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
    if (!o.run) continue;
    await b.eval(`(() => { game.cameraOverride = null; game.player.script = null; return 1; })()`);
  }
  // the airboat run (chase() returns after its seconds; sample while it drives)
  b.eval(`chase(${q.x}, ${q.z}, ${q.h}, 13, ${SECS})`).catch(() => 0);
  await b.sleep(8000);
  for (let t = 8; t < SECS - 2; t += 2) {
    const s = JSON.parse(await b.eval(WINDOW));
    report.run.push(s);
    lg(`run med ${s.med} p95 ${s.p95} calls ${s.calls} tris ${s.tris}k prog ${s.programs} gpu ${s.gpu} gl ${s.gl} | ${s.cpu}`);
  }
  // per pass (main / each shadow map) and per object: triangles and draws over 20 frames
  const passes = await b.eval(`(async () => {
    const r = game.renderer, orig = r.renderBufferDirect, acc = {};
    r.renderBufferDirect = function (cam, scene, geo, mat, obj, group) {
      const pass = scene ? 'main' : 'shadow:' + (cam.parent?.name || cam.name || cam.type) + ':' + (r.getRenderTarget()?.width || 0);
      const n = (geo.index ? geo.index.count : geo.attributes.position?.count || 0) / 3 * (obj.isInstancedMesh ? obj.count : 1);
      const key = (obj.name || obj.parent?.name || '?').replace(/[0-9_].*$/, '') || '?';
      const a = (acc[pass] ||= { tris: 0, draws: 0, by: {} });
      a.tris += n; a.draws++; a.by[key] = (a.by[key] || 0) + n;
      return orig.apply(this, arguments);
    };
    await new Promise((res) => { let k = 0; (function f() { if (++k < 20) requestAnimationFrame(f); else res(); })(); });
    r.renderBufferDirect = orig;
    const out = {};
    for (const [p, a] of Object.entries(acc)) out[p] = { trisK: Math.round(a.tris / 20 / 1000), draws: Math.round(a.draws / 20), top: Object.entries(a.by).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, v]) => k + ':' + Math.round(v / 20 / 1000) + 'k') };
    return JSON.stringify(out);
  })()`);
  report.passes = JSON.parse(passes);
  lg('passes ' + passes);
  if (!o.noprofile) {
    const p = await b.eval(`(async () => JSON.stringify(await profile()))()`);
    report.profiles.push(JSON.parse(p));
    lg('profile ' + p);
  }
  const all = report.run.flatMap((s) => s.ts || []).sort((a, b) => a - b);
  const pct = (q) => all[Math.min(all.length - 1, Math.floor(all.length * q))];
  const avg = (k) => Math.round(report.run.reduce((a, s) => a + s[k], 0) / report.run.length);
  report.summary = {
    frames: all.length,
    medMs: pct(0.5),
    p95Ms: pct(0.95),
    calls: avg('calls'),
    trisK: avg('tris'),
    gpuMed: [...report.run.map((s) => s.gpu).filter((x) => x != null)].sort((a, b) => a - b)[report.run.length >> 1] ?? null,
  };
  report.errors = b.errors.slice(err0, err0 + 30);
  lg('summary ' + JSON.stringify(report.summary) + ' errors ' + (b.errors.length - err0));
  fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
 }
});
