#!/usr/bin/env node
// Per-pass render census (overnight 60 fps, Nov 22, Agent R). Runs the built-in bench route headless
// (?bench=probe&benchroute=full&benchonly=<segs>) and, in the middle of each driven segment, records over N frames:
//  - every renderer.render() call (pass = scene name | target size), its CPU ms, draws, distinct programs, triangles;
//  - the shadow map render, split per light (sun far static, near static, dynamic), with draws, casters and how often
//    each light actually re-rendered;
//  - the main pass split into: shadow, projection + sort (render start to first draw), draw submission.
//   node tools/v2/perf/passes_nov22.mjs [--port 5271] [--segs downtown,keys] [--q "&foo=0"] [--frames 90] [--out name]
//   --ab "<js>": a second census in the same session after evaluating this expression (A/B a runtime switch)
import fs from 'node:fs';
import { withBrowser, GAME_READY } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const next = argv[i + 1];
    o[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : true;
  }
}
const port = o.port || 5271;
const segs = String(o.segs || 'downtown,keys').split(',');
const FRAMES = +(o.frames || 90);
const out = o.out ? `docs/v2/reports/passes-${o.out}.json` : null;

const CENSUS = `(async (FR) => {
  const r = game.renderer;
  const sm = r.shadowMap;
  const props = r.properties;
  const lightOf = new Map();
  game.scene.traverse((l) => {
    if (l.isLight && l.shadow?.camera) lightOf.set(l.shadow.camera, l.name || l.type);
  });
  const acc = {};
  let pass = null;
  let depth = 0;
  let firstDraw = 0;
  const now = () => performance.now();
  const P = (k) => (acc[k] ||= { ms: 0, draws: 0, tris: 0, calls: 0, progs: new Set(), by: {}, renders: 0 });
  const origRender = r.render;
  const origRBD = r.renderBufferDirect;
  const origSM = sm.render;
  let mainProj = 0, mainSubmit = 0, mainFrames = 0, shadowMs = 0;
  r.render = function (scene, cam) {
    const rt = r.getRenderTarget();
    const key = (scene.name || scene.type) + '|' + (rt ? rt.width + 'x' + rt.height : 'screen');
    const prev = pass;
    pass = key;
    depth++;
    const a = P(key);
    a.calls++;
    const isMain = scene === game.scene && depth === 1;
    firstDraw = 0;
    shadowMs = 0;
    const t0 = now();
    try {
      return origRender.apply(this, arguments);
    } finally {
      const t1 = now();
      a.ms += t1 - t0 - (isMain ? shadowMs : 0);
      if (isMain && firstDraw) {
        mainFrames++;
        mainProj += firstDraw - t0 - shadowMs;
        mainSubmit += t1 - firstDraw;
      }
      depth--;
      pass = prev;
    }
  };
  sm.render = function (lights, scene, cam) {
    const t0 = now();
    const prev = pass;
    try {
      return origSM.apply(this, arguments);
    } finally {
      pass = prev;
      shadowMs += now() - t0;
      P('shadow(all)').ms += now() - t0;
    }
  };
  r.renderBufferDirect = function (cam, scene, geo, mat, obj) {
    let key = pass;
    const ln = lightOf.get(cam);
    if (ln) {
      key = 'shadow:' + ln;
    } else if (!firstDraw) {
      firstDraw = now();
    }
    const a = P(key);
    if (ln && a._f !== frame) {
      a._f = frame;
      a.renders++;
    }
    a.draws++;
    const n = ((geo.index ? geo.index.count : geo.attributes.position?.count || 0) / 3) * (obj.isInstancedMesh ? obj.count : 1);
    a.tris += n;
    const pr = props.get(mat).currentProgram;
    if (pr) a.progs.add(pr.id);
    let top = obj;
    while (top.parent && top.parent !== game.scene && top.parent.name !== 'miami-city') top = top.parent;
    const k = (top.name || top.type).replace(/[-_:]?[0-9].*$/, '') || '?';
    a.by[k] = (a.by[k] || 0) + 1;
    return origRBD.apply(this, arguments);
  };
  const sc = game.scene;
  const origUMW = sc.updateMatrixWorld;
  let umwMs = 0;
  sc.updateMatrixWorld = function () {
    const t0 = now();
    try {
      return origUMW.apply(this, arguments);
    } finally {
      umwMs += now() - t0;
    }
  };
  let frame = 0;
  const gaps = [];
  const sys0 = {};
  let last = now();
  await new Promise((res) => {
    (function f() {
      const n = now();
      gaps.push(n - last);
      last = n;
      if (++frame < FR) requestAnimationFrame(f);
      else res();
    })();
  });
  r.render = origRender;
  r.renderBufferDirect = origRBD;
  sm.render = origSM;
  delete sc.updateMatrixWorld;
  let nodes = 0, visNodes = 0, visMeshes = 0, culledOff = 0;
  sc.traverse(() => nodes++);
  sc.traverseVisible((ob) => {
    visNodes++;
    if (ob.isMesh || ob.isLine || ob.isPoints || ob.isSprite) {
      visMeshes++;
      if (ob.frustumCulled === false) culledOff++;
    }
  });
  gaps.shift();
  gaps.sort((x, y) => x - y);
  const res = {
    seg: game.bench?.seg?.id || null,
    frames: FR,
    gapMed: +gaps[gaps.length >> 1].toFixed(1),
    mainProjMs: +(mainProj / Math.max(1, mainFrames)).toFixed(2),
    mainSubmitMs: +(mainSubmit / Math.max(1, mainFrames)).toFixed(2),
    sys: Object.entries(game.perf?.sysAvg || {}).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, v]) => k + ':' + (+v).toFixed(1)).join(' '),
    infoCalls: r.info.render.calls,
    matrixWorldMs: +(umwMs / FR).toFixed(2),
    nodes, visNodes, visMeshes, frustumCulledOff: culledOff,
    programsLive: r.info.programs.length,
    passes: {},
  };
  for (const [k, a] of Object.entries(acc)) {
    res.passes[k] = {
      msPerFrame: +(a.ms / FR).toFixed(2),
      drawsPerFrame: +(a.draws / FR).toFixed(1),
      drawsPerRender: a.renders ? Math.round(a.draws / a.renders) : undefined,
      rendersPerFrame: a.renders ? +(a.renders / FR).toFixed(2) : +(a.calls / FR).toFixed(2),
      trisK: Math.round(a.tris / FR / 1000),
      programs: a.progs.size,
      top: Object.entries(a.by).sort((x, y) => y[1] - x[1]).slice(0, 10).map(([kk, v]) => kk + ':' + (v / FR).toFixed(1)).join(' '),
    };
  }
  return JSON.stringify(res);
})`;

const report = { q: o.q || '', runs: [] };
await withBrowser({ width: 1512, height: 949, maxSeconds: 900 }, async (b) => {
  await b.goto(
    `http://127.0.0.1:${port}/?mute&bench=probe&benchroute=full&benchonly=${segs.join(',')}${o.q || ''}`,
  );
  await b.waitFor(GAME_READY, 600);
  const seen = new Set();
  const t0 = Date.now();
  while (seen.size < segs.length && Date.now() - t0 < 700000) {
    await b.sleep(1000);
    const st = JSON.parse(
      await b.eval(
        `JSON.stringify({ seg: game.bench?.seg?.id || null, t: game.bench?.seg ? (performance.now() - game.bench.seg.t0) / 1000 : 0, settle: !!game.bench?.seg?.settle, done: !!window.__benchDone })`,
      ),
    );
    if (st.done) break;
    if (!st.seg || seen.has(st.seg) || st.settle || st.t < 8) continue;
    seen.add(st.seg);
    const c = JSON.parse(await b.eval(`${CENSUS}(${FRAMES})`));
    console.log(JSON.stringify(c, null, 1));
    report.runs.push(c);
    if (o.ab) {
      await b.eval(`(() => { ${o.ab}; return 1; })()`);
      await b.sleep(1500);
      const c2 = JSON.parse(await b.eval(`${CENSUS}(${FRAMES})`));
      c2.ab = o.ab;
      console.log(JSON.stringify(c2, null, 1));
      report.runs.push(c2);
    }
    if (o.shot) {
      await b
        .screenshot(`${o.shot}_${st.seg}.jpg`, { format: 'jpeg', quality: 85 })
        .catch(() => 0);
    }
  }
  report.errors = b.errors.slice(0, 20);
  console.log('errors', b.errors.length);
});
if (out) fs.writeFileSync(out, JSON.stringify(report, null, 1));
