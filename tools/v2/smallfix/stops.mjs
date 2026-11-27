#!/usr/bin/env node
// Small fixes Nov 21, item 3: street STOP plates on their posts. Measures every STOP sign on the map from the instanced
// meshes (plate center vs post axis, plate height vs post top, plate facing vs the approach, sign on a carriageway) and
// takes close shots of a few city-street signs.
//   node tools/v2/smallfix/stops.mjs --tag before|after [--q "..."] [--n 4]
import fs from 'node:fs';
import { withBrowser, startGame } from '../browser.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const TAG = arg('tag', 'probe');
const Q = arg('q', '');
const N = +arg('n', 4);
const OUT = 'docs/v2/shots/smallfix_nov21';
fs.mkdirSync(OUT, { recursive: true });

// Per STOP sign: world bounding boxes of its post and plate instances.
const MEASURE = `(async () => {
  const T = await import('/node_modules/.vite/deps/three.js');
  const find = (n) => { let o = null; game.scene.traverse((m) => { if (!o && m.isInstancedMesh && m.name === n) o = m; }); return o; };
  const post = find('reg-sign-posts');
  const plate = find('reg-stop');
  if (!post || !plate) return JSON.stringify({ error: 'no meshes', post: !!post, plate: !!plate });
  const m = new T.Matrix4();
  const bb = (mesh, i) => {
    mesh.getMatrixAt(i, m);
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    return mesh.geometry.boundingBox.clone().applyMatrix4(m);
  };
  // the post instances are stops first, then the limits (same order as regulatory.v2.js)
  const rows = [];
  const PL = game.placement;
  const fw = new T.Vector3();
  const q = new T.Quaternion();
  const pv = new T.Vector3();
  const sv = new T.Vector3();
  for (let i = 0; i < plate.count; i++) {
    const a = bb(post, i);
    const b = bb(plate, i);
    plate.getMatrixAt(i, m);
    m.decompose(pv, q, sv);
    fw.set(0, 0, 1).applyQuaternion(q);
    const ax = (a.min.x + a.max.x) / 2;
    const az = (a.min.z + a.max.z) / 2;
    const px = (b.min.x + b.max.x) / 2;
    const pz = (b.min.z + b.max.z) / 2;
    const off = Math.hypot(px - ax, pz - az);
    // how far in front of the post axis the plate sits along its own facing vs sideways off the axis
    const fwd = (px - ax) * fw.x + (pz - az) * fw.z;
    const side = Math.sqrt(Math.max(0, off * off - fwd * fwd));
    rows.push({
      i,
      x: +ax.toFixed(1),
      z: +az.toFixed(1),
      side: +side.toFixed(3),
      fwd: +fwd.toFixed(3),
      plateTop: +(b.max.y - a.min.y).toFixed(2),
      plateBottom: +(b.min.y - a.min.y).toFixed(2),
      postTop: +(a.max.y - a.min.y).toFixed(2),
      onRoad: PL?.onRoad ? !!PL.onRoad(ax, az, 0.1) : null,
    });
  }
  const bad = rows.filter((r) => r.side > 0.05 || r.fwd < 0 || r.fwd > 0.12 || r.plateTop > r.postTop + 0.05 || r.onRoad);
  const st = (k) => { const v = rows.map((r) => r[k]).sort((p, q2) => p - q2); return { min: v[0], med: v[v.length >> 1], max: v[v.length - 1] }; };
  return JSON.stringify({ n: rows.length, bad: bad.length, side: st('side'), fwd: st('fwd'), plateTop: st('plateTop'),
    plateBottom: st('plateBottom'), postTop: st('postTop'), onRoad: rows.filter((r) => r.onRoad).length,
    badSample: bad.slice(0, 12), rows });
})()`;

const rep = { tag: TAG, q: Q };
await withBrowser({ width: 1280, height: 720, maxSeconds: 1200 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1' + (Q ? '&' + Q : ''));
  await startGame(b);
  await b.eval(
    '(() => { game.timeExternal = true; game.timeOfDay = 12; return 1; })()',
  );
  await b.waitFor('game.regSigns && game.regSigns.stops > 0', 120);
  const M = JSON.parse(await b.eval(MEASURE, 120000));
  rep.measure = { ...M, rows: undefined };
  console.log(JSON.stringify(rep.measure, null, 1).slice(0, 2500));
  // close shots: stop signs near downtown, Little Havana and Edgewater city streets
  const picks = [];
  for (const [cx, cz] of [
    [407, -110],
    [-660, -55],
    [308, -1452],
    [0, 1760],
  ]) {
    const near = (M.rows || [])
      .filter((r) => !r.onRoad)
      .sort(
        (p, q) =>
          Math.hypot(p.x - cx, p.z - cz) - Math.hypot(q.x - cx, q.z - cz),
      );
    if (near[0]) picks.push(near[0]);
    if (picks.length >= N) break;
  }
  rep.shots = [];
  for (const [k, s] of picks.entries()) {
    await b.eval(
      `(async () => { const P = game.player; const c = game.city; const x = ${s.x} + 6, z = ${s.z} + 6;
      const y = c.groundHeightAt(x, z) + 1.2; P.body.setTranslation({ x, y, z }, true); P.position.set(x, y, z);
      for (let i = 0; i < 120; i++) { if (!c.collidersReadyAt || c.collidersReadyAt(x, z)) break;
        await new Promise((r) => setTimeout(r, 250)); } return 1; })()`,
      120000,
    );
    await b.sleep(7000);
    // facing of this plate: from the instance matrix
    const view = JSON.parse(
      await b.eval(`(async () => { const T = await import('/node_modules/.vite/deps/three.js');
      let pl = null; game.scene.traverse((m) => { if (!pl && m.isInstancedMesh && m.name === 'reg-stop') pl = m; });
      const m = new T.Matrix4(); pl.getMatrixAt(${s.i}, m); const p = new T.Vector3(), q = new T.Quaternion(), sc = new T.Vector3();
      m.decompose(p, q, sc); const f = new T.Vector3(0, 0, 1).applyQuaternion(q);
      return JSON.stringify({ fx: f.x, fz: f.z, y: game.city.groundHeightAt(${s.x}, ${s.z}) }); })()`),
    );
    for (const [nm, ang, dist, hgt] of [
      ['front', 0.35, 4.2, 1.9],
      ['side', 1.45, 2.6, 2.2],
    ]) {
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const dx = view.fx * ca - view.fz * sa;
      const dz = view.fx * sa + view.fz * ca;
      await b.eval(`(() => { game.cameraOverride = (dt, cam) => {
        cam.position.set(${s.x + dx * dist}, ${view.y + hgt}, ${s.z + dz * dist});
        cam.lookAt(${s.x}, ${view.y + 2.1}, ${s.z}); return true; }; return 1; })()`);
      await b.sleep(1800);
      const f = `${OUT}/stop_${k}_${nm}_${TAG}.jpg`;
      await b.screenshot(f, { format: 'jpeg' });
      rep.shots.push(f);
    }
  }
  rep.errors = [...new Set(b.errors)].slice(0, 20);
});
fs.writeFileSync(`${OUT}/stops_${TAG}.json`, JSON.stringify(rep, null, 1));
console.log('shots', rep.shots?.length, 'errors', rep.errors?.length);
