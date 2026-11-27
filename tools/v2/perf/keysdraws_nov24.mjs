// Keys draw census (Nov 24, 30 fps floor): runs the bench's Keys drive (?bench, benchroute=full, benchonly=keys) in the
// test browser and, every few seconds of the drive, records every draw for 10 frames: main pass and shadow passes apart,
// by owner (top-level scene child, or the city child under miami-city; countryside split by class), with triangles.
//   node tools/v2/perf/keysdraws_nov24.mjs [--port 5200] [--q "&vegmerge=0"] [--out name] [--shot path]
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
const port = o.port || 5200;
const seg = o.seg || 'keys';

const CENSUS = `(async () => {
  const DETAIL = ${o.detail ? 'new RegExp(' + JSON.stringify(o.detail) + ')' : 'null'};
  const r = game.renderer;
  const cam = game.camera;
  const city = game.scene.getObjectByName('miami-city');
  const ownerOf = (o) => {
    let n = o;
    let below = null;
    let cs = null;
    while (n.parent && n.parent !== game.scene) {
      if (n.parent === city) below = n;
      if (!cs && n.name && n.name.startsWith('cs:')) cs = n.name;
      n = n.parent;
    }
    if (below) return 'city/' + (below.name || below.type).replace(/-?-?\\d+,-?\\d+$/, '');
    let k = n.name || n.userData?.kind || n.type;
    if (k === 'countryside') {
      const nm = (cs || o.name || '').split(':').slice(0, 2).join(':');
      k += '/' + nm;
    }
    return k;
  };
  const owners = new Map();
  const tot = { main: 0, shadow: 0, mainTri: 0, shadowTri: 0, other: 0 };
  const orig = r.renderBufferDirect;
  r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    const shadow = camera.isOrthographicCamera || material.isMeshDepthMaterial || material.isMeshDistanceMaterial || r.getRenderTarget()?.isWebGLShadowRenderTarget || (r.shadowMap && r._shadowPass);
    const main = camera === cam || camera.parent === cam || camera.isArrayCamera;
    const kind = main ? 'main' : shadow ? 'shadow' : 'other';
    const idx = geometry.index;
    let cnt = idx ? idx.count : geometry.attributes.position?.count || 0;
    if (group) cnt = Math.min(cnt, group.count);
    if (geometry.drawRange && Number.isFinite(geometry.drawRange.count)) cnt = Math.min(cnt, geometry.drawRange.count);
    let inst = 1;
    if (object.isInstancedMesh) inst = object.count;
    else if (geometry.isInstancedBufferGeometry) inst = geometry.instanceCount;
    const tri = object.isMesh ? (cnt / 3) * inst : 0;
    let k = ownerOf(object);
    if (DETAIL && DETAIL.test(k) && kind === 'main') {
      if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere();
      const c = object.geometry.boundingSphere.center.clone().applyMatrix4(object.matrixWorld);
      const d = object.isInstancedMesh ? -1 : Math.round(c.distanceTo(cam.position) / 25) * 25;
      let nm = object.name || object.parent?.name || '';
      if (!nm) nm = 'g:' + (geometry.name || '') + ' m:' + (material.name || material.type) + ' v' + (idx ? idx.count : 0) + ' p:' + (object.parent?.type || '') + (object.parent?.parent?.name ? '<' + object.parent.parent.name : '');
      k += ' > ' + nm.slice(0, 70) + (d >= 0 ? ' @' + d : ' x' + inst);
    }
    let e = owners.get(k);
    if (!e) owners.set(k, (e = { main: 0, shadow: 0, other: 0, mainTri: 0, shadowTri: 0 }));
    e[kind]++;
    tot[kind]++;
    if (kind === 'main') { e.mainTri += tri; tot.mainTri += tri; }
    if (kind === 'shadow') { e.shadowTri += tri; tot.shadowTri += tri; }
    return orig.apply(this, arguments);
  };
  const F = 10;
  let frames = 0;
  const t0 = performance.now();
  await new Promise((res) => {
    const tick = () => { frames++; if (frames >= F) res(); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const ms = (performance.now() - t0) / F;
  r.renderBufferDirect = orig;
  const per = (v) => +(v / frames).toFixed(1);
  const rows = [...owners].map(([k, e]) => [k, per(e.main), per(e.shadow), Math.round(e.mainTri / frames / 1000), Math.round(e.shadowTri / frames / 1000), per(e.other)]).sort((a, b) => (b[1] + b[2]) - (a[1] + a[2]));
  const p = game.player.position;
  return JSON.stringify({ at: [Math.round(p.x), Math.round(p.z)], ms: +ms.toFixed(1), frames, main: per(tot.main), shadow: per(tot.shadow), other: per(tot.other), mainKTri: Math.round(tot.mainTri / frames / 1000), shadowKTri: Math.round(tot.shadowTri / frames / 1000), dpr: r.getPixelRatio(), size: [r.domElement.width, r.domElement.height], floor: game.floor30?.level, rows: rows.slice(0, 160) });
})()`;

await withBrowser({ width: 1600, height: 900, maxSeconds: 900 }, async (b) => {
  await b.goto(
    `http://127.0.0.1:${port}/?mute&bench=probe&benchroute=full&benchonly=${seg}${o.q || ''}`,
  );
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  for (let i = 0; i < 80; i++) {
    const st = await b.eval(
      `JSON.stringify({ seg: game.bench?.seg?.id || null, settle: !!game.bench?.seg?.settle, title: !!game.ui?.title, n: game.bench?.segs?.length })`,
    );
    console.log('bench', st);
    const j = JSON.parse(st);
    if (j.seg === seg && !j.settle) break;
    await b.sleep(5000);
  }
  const samples = [];
  for (let i = 0; i < 4; i++) {
    await b.sleep(i === 0 ? 2500 : 4000);
    const j = JSON.parse(await b.eval(CENSUS));
    samples.push(j);
    console.log(
      `t${i} at ${j.at} ${j.ms} ms/frame main ${j.main} draws ${j.mainKTri}k tri, shadow ${j.shadow} draws ${j.shadowKTri}k tri, other ${j.other}, floor ${j.floor}, ${j.size}`,
    );
    if (i === 1 && o.shot) await b.screenshot(o.shot);
  }
  if (o.dump) {
    const js = fs.readFileSync(o.dump, 'utf8');
    const out = await b.eval(js);
    fs.writeFileSync(
      `docs/v2/reports/keysdraws-${o.out || 'run'}-dump.json`,
      out,
    );
    console.log('DUMP', String(out).slice(0, 6000));
  }
  // owner table summed over the samples
  const sum = new Map();
  for (const s of samples) {
    for (const r of s.rows) {
      const e = sum.get(r[0]) || [0, 0, 0, 0, 0];
      for (let c = 0; c < 5; c++) e[c] += r[c + 1] / samples.length;
      sum.set(r[0], e);
    }
  }
  const rows = [...sum].sort((a, b) => b[1][0] + b[1][1] - (a[1][0] + a[1][1]));
  console.log('main  shadow  mainKtri shadowKtri other  owner');
  for (const [k, e] of rows.slice(0, +(o.top || 40))) {
    console.log(e.map((v) => v.toFixed(0).padStart(6)).join(' '), k);
  }
  fs.writeFileSync(
    `docs/v2/reports/keysdraws-${o.out || 'run'}.json`,
    JSON.stringify({ samples, rows }, null, 1),
  );
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 5));
});
