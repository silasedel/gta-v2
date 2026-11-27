// Draw owners (60 fps pass, Nov 22): standing at a place, every main-pass draw is tagged with its owner (top-level scene
// child, or the city child under miami-city) and the owner's distance and on-screen size, so draws that cannot be seen
// (far set pieces, interiors behind walls) are easy to spot.
//   node tools/v2/perf/drawowners_nov22.mjs [--port 5200] [--at 407,-110] [--yaw 0] [--q "&foo=0"] [--out name] [--shot path]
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
const port = o.port || 5200;

await withBrowser({ width: 1280, height: 720, maxSeconds: 420 }, async (b) => {
  await b.goto(`http://127.0.0.1:${port}/?mute${o.q || ''}`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(
    `(() => { game.timeExternal = true; game.timeOfDay = 14; game.teleport(${X}, undefined, ${Z}, ${YAW}); return 1; })()`,
  );
  await b.sleep(25000);
  if (o.drive) {
    await b.eval(
      `(() => { const p = game.player.position; const V = p.clone(); V.x += 4; const v = game.vehicles.spawn('sedan', V, 0, { snap: true }); if (v) game.enterVehicle(v); return !!v; })()`,
    );
    await b.key('KeyW', true, 'w');
    await b.sleep(+o.drive > 1 ? +o.drive * 1000 : 6000);
  }
  if (o.updaters) {
    console.log(
      await b.eval(
        `JSON.stringify(game.updaters.map((u, i) => i + ' ' + (u.name || '') + ' ' + String(u).slice(0, 160).replace(/\\s+/g, ' ')).slice(0, 80))`,
      ),
    );
  }
  const CENSUS = `(async () => {
    const r = game.renderer;
    const cam = game.camera;
    const owners = new Map();
    let frames = 0;
    const city = game.scene.getObjectByName('miami-city');
    const ownerOf = (o) => {
      let n = o;
      let below = null;
      while (n.parent && n.parent !== game.scene) {
        if (n.parent === city) below = n;
        n = n.parent;
      }
      if (below) return 'city/' + (below.name || below.type);
      return n.name || n.userData?.kind || n.type + '#' + n.id;
    };
    const sph = new (game.camera.position.constructor)();
    const orig = r.renderBufferDirect;
    r.renderBufferDirect = function (camera, scene, geometry, material, object) {
      if (camera === cam || camera.parent === cam || camera.isArrayCamera || (!camera.isOrthographicCamera && camera.fov)) {
        const empty = (object.isInstancedMesh && object.count === 0) || geometry?.drawRange?.count === 0;
        if (empty && game.emptySkip?.on) return orig.apply(this, arguments);
        let k = ownerOf(object);
        // --detail owner: that owner's draws by object name / material / instance count
        if (k === ${JSON.stringify(String(o.detail || ''))})
          k += ' > ' + (object.name || object.parent?.name || object.type) + ' / ' + (material.name || material.type) + (object.isInstancedMesh ? ' x' + object.count : '');
        let e = owners.get(k);
        if (!e) owners.set(k, (e = { n: 0, minD: 1e9, maxPx: 0, mats: new Set() }));
        e.n++;
        e.mats.add(material.uuid);
        if (geometry.boundingSphere || geometry.computeBoundingSphere) {
          if (!geometry.boundingSphere) geometry.computeBoundingSphere();
          const bs = geometry.boundingSphere;
          if (!object.isInstancedMesh && !object.isBatchedMesh) {
            sph.copy(bs.center).applyMatrix4(object.matrixWorld);
            const s = object.matrixWorld.getMaxScaleOnAxis();
            const d = Math.max(1, sph.distanceTo(cam.position));
            const px = (bs.radius * s / d) * (r.domElement.height / 2) / Math.tan((cam.fov * Math.PI) / 360);
            if (d < e.minD) e.minD = d;
            if (px > e.maxPx) e.maxPx = px;
          }
        }
      }
      return orig.apply(this, arguments);
    };
    await new Promise((res) => {
      const tick = () => { frames++; if (frames >= 20) res(); else requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    r.renderBufferDirect = orig;
    const rows = [...owners].map(([k, e]) => [k, +(e.n / frames).toFixed(1), e.mats.size, Math.round(e.minD), Math.round(e.maxPx)]).sort((a, b) => b[1] - a[1]);
    const total = rows.reduce((s, x) => s + x[1], 0);
    const p = game.player.position;
    return JSON.stringify({ at: [Math.round(p.x), Math.round(p.z)], frames, total: +total.toFixed(1), calls: r.info.render.calls, programs: r.info.programs?.length, rows: rows.slice(0, 60) });
  })()`;
  const result = await b.eval(CENSUS);
  if (o.shot) await b.screenshot(o.shot);
  // --ab "js": run the census again after this expression (same place, same session) and print the difference by owner
  if (o.ab) {
    await b.eval(`(() => { ${o.ab}; return 1; })()`);
    await b.sleep(1500);
    const after = JSON.parse(await b.eval(CENSUS));
    if (o.shot) await b.screenshot(o.shot.replace(/(\.\w+)$/, '_ab$1'));
    const before = new Map(JSON.parse(result).rows.map((r) => [r[0], r[1]]));
    console.log(
      'A/B',
      o.ab,
      'main draws',
      JSON.parse(result).total,
      '->',
      after.total,
    );
    for (const r of after.rows) {
      const d = +(r[1] - (before.get(r[0]) || 0)).toFixed(1);
      if (Math.abs(d) >= 1) console.log('  ', d, r[0]);
    }
  }
  const out = o.out || 'run';
  fs.writeFileSync(`docs/v2/reports/drawowners-${out}.json`, result);
  const j = JSON.parse(result);
  console.log(
    'at',
    j.at,
    'main draws/frame',
    j.total,
    'calls',
    j.calls,
    'programs',
    j.programs,
  );
  console.log('draws  mats  minDist  maxPx  owner');
  for (const r of j.rows) console.log(r[1], r[2], r[3], r[4], r[0]);
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 5));
});
