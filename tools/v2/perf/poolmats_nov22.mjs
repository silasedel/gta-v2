#!/usr/bin/env node
// Material census of what the main pass draws (draw-merge job, Nov 22): standing at a place, every main-pass draw is
// grouped by owner and by "merge signature" (material type + every property except the textures and colors), with the
// texture sizes, so groups that differ only by texture / color (atlas or texture-array candidates) are easy to see.
//   node tools/v2/perf/poolmats_nov22.mjs [--port 5291] [--at 407,-110] [--yaw 0] [--q "&foo=0"] [--out name]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const next = argv[i + 1];
    o[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : true;
  }
}
const [X, Z] = String(o.at || '407,-110')
  .split(',')
  .map(Number);
const YAW = +(o.yaw || 0);
const port = o.port || 5291;

await withBrowser({ width: 1280, height: 720, maxSeconds: 300 }, async (b) => {
  await b.goto(`http://127.0.0.1:${port}/?mute&benchpreset=perf60${o.q || ''}`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(
    `(() => { game.timeExternal = true; game.timeOfDay = 14; game.teleport(${X}, undefined, ${Z}, ${YAW}); return 1; })()`,
  );
  await b.sleep(30000);
  const CENSUS = `(async () => {
    const r = game.renderer;
    const cam = game.camera;
    const city = game.scene.getObjectByName('miami-city');
    const ownerOf = (o) => {
      let n = o;
      let below = null;
      while (n.parent && n.parent !== game.scene) {
        if (n.parent === city) below = n;
        n = n.parent;
      }
      if (below) return 'city/' + (below.name || below.type);
      return n.name || n.type;
    };
    const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap'];
    const sig = (m, obj) => {
      const parts = [m.type, obj.isInstancedMesh ? 'inst' : obj.isBatchedMesh ? 'batch' : obj.isSkinnedMesh ? 'skin' : 'mesh'];
      for (const k of texKeys) if (m[k]) parts.push(k);
      parts.push('t' + m.transparent, 'a' + (m.alphaTest || 0), 's' + m.side, 'vc' + m.vertexColors, 'ic' + !!obj.instanceColor);
      parts.push('obc' + (m.customProgramCacheKey ? m.customProgramCacheKey().slice(0, 40) : ''));
      parts.push('def' + JSON.stringify(m.defines || {}).slice(0, 60));
      return parts.join('|');
    };
    const groups = new Map();
    let frames = 0;
    const renders = [];
    const origR = r.render;
    r.render = function (scene, camera) {
      if (frames !== 5 || scene !== game.scene) return origR.apply(this, arguments);
      const c0 = r.info.render.calls;
      const rt = r.getRenderTarget();
      const e = { cam: camera === cam ? 'main' : camera.type + ':' + (camera.name || ''), rt: rt ? rt.width + 'x' + rt.height : 'screen', mask: camera.layers.mask, ovr: scene.overrideMaterial?.type || '' };
      try {
        return origR.apply(this, arguments);
      } finally {
        e.calls = r.info.render.calls - c0;
        renders.push(e);
      }
    };
    const orig = r.renderBufferDirect;
    r.renderBufferDirect = function (camera, scene, geometry, material, object) {
      if (frames === 5 && camera === cam) {
        const k = ownerOf(object) + ' :: ' + sig(material, object);
        let e = groups.get(k);
        if (!e) groups.set(k, (e = { n: 0, mats: new Set(), tex: new Set(), cols: new Set(), rm: new Set(), verts: 0 }));
        e.n++;
        e.mats.add(material.uuid);
        const t = material.map?.image;
        if (t) e.tex.add((t.width || 0) + 'x' + (t.height || 0));
        e.cols.add(material.color?.getHexString?.());
        e.rm.add((material.roughness ?? '') + '/' + (material.metalness ?? ''));
        e.verts += geometry.attributes.position?.count || 0;
      }
      return orig.apply(this, arguments);
    };
    await new Promise((res) => {
      const tick = () => { frames++; if (frames >= 7) res(); else requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    r.renderBufferDirect = orig;
    r.render = origR;
    const rows = [...groups].map(([k, e]) => ({ k, n: e.n, mats: e.mats.size, tex: [...e.tex].join(' '), cols: e.cols.size, rm: [...e.rm].slice(0, 6).join(' '), verts: e.verts })).sort((a, b) => b.n - a.n);
    return JSON.stringify({ total: rows.reduce((s, x) => s + x.n, 0), programs: r.info.programs?.length, rows, renders });
  })()`;
  const res = JSON.parse(await b.eval(CENSUS));
  fs.writeFileSync(
    `docs/v2/reports/poolmats-${o.out || 'run'}.json`,
    JSON.stringify(res, null, 1),
  );
  console.log('main draws', res.total, 'programs', res.programs);
  console.log('scene renders', JSON.stringify(res.renders));
  for (const r of res.rows.slice(0, +(o.top || 50)))
    console.log(r.n, r.mats, r.cols, '|', r.tex, '|', r.rm, '|', r.k);
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 5));
});
