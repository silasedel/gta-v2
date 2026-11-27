// Repeated-crash dent check (Nov 21, QA: dents grew into tall spikes). One session:
//   node tools/v2/cars/dent_crash.mjs --out <dir> [--key sedan5] [--hits 5] [--speed 14] [--q <url flags>] [--tag a]
// 1. wall: the car is launched nose first at --speed m/s toward the building line beside a curb, --hits times (damage kept)
// 2. car: a second car is parked behind it and it backs into it at the same speed, --hits times
// After each series: front, rear and both three-quarter shots (<tag>_<series>_<view>.png) and the largest vertex offset of
// the paint mesh from its rest pose (dent cap check).
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--')) {
    const k = a[i].slice(2);
    o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
  }
}
const OUT = path.resolve(o.out || 'docs/v2/shots/cars_nov21/dents');
fs.mkdirSync(OUT, { recursive: true });
const KEY = o.key || 'sedan5';
const HITS = +(o.hits || 5);
const SPEED = +(o.speed || 14);
const TAG = o.tag || 'a';

const SPOT = `(() => {
  const g = game.city.roadGraph;
  const p = game.player.position;
  const r = g.nearestEdge ? g.nearestEdge(p.x, p.z) : null;
  const e = r?.edge || r;
  const pts = e.pts;
  const i = Math.max(1, Math.min(pts.length - 1, Math.floor(pts.length / 2)));
  const A = pts[i - 1];
  const B = pts[i];
  const ax = A.x ?? A[0];
  const az = A.z ?? A[1];
  const bx = B.x ?? B[0];
  const bz = B.z ?? B[1];
  const dx = bx - ax;
  const dz = bz - az;
  const L = Math.hypot(dx, dz) || 1;
  return JSON.stringify({ x: (ax + bx) / 2, z: (az + bz) / 2, ux: dx / L, uz: dz / L, w: e.width || 10 });
})()`;

await withBrowser(
  { width: 1280, height: 800, maxSeconds: +(o.max || 420) },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q ? '&' + o.q : ''));
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      300,
    );
    await startGame(b);
    await b.eval(`(() => {
      game.timeExternal = true;
      game.timeOfDay = 11.5;
      const css = document.createElement('style');
      css.textContent = 'body > *:not(canvas) { visibility: hidden !important; }';
      document.head.appendChild(css);
      game.teleport(407, undefined, -110, 0);
      return 1;
    })()`);
    await b.sleep(10000);
    const s = JSON.parse(await b.eval(SPOT));
    // the curb side: perpendicular to the road, toward the buildings
    const nx = -s.uz;
    const nz = s.ux;
    const maxOff = `(() => {
    const m = window.__dc?.car?.parts?.paint;
    if (!m || !m.userData.restPos) return 0;
    const p = m.geometry.attributes.position.array;
    const r = m.userData.restPos;
    let mx = 0;
    for (let i = 0; i < p.length; i += 3) mx = Math.max(mx, Math.hypot(p[i] - r[i], p[i + 1] - r[i + 1], p[i + 2] - r[i + 2]));
    return Math.round(mx * 1000) / 10;
  })()`;
    async function shots(series) {
      for (const [view, eye] of [
        ['f', [0.4, 1.3, 5.5]],
        ['r', [-0.4, 1.3, -5.5]],
        ['fl', [3.6, 1.6, 3.6]],
        ['rr', [-3.6, 1.6, -3.6]],
      ]) {
        await b.eval(`(() => {
        const T = window.THREE || game.THREE;
        const eye = new T.Vector3(${eye});
        game.cameraOverride = (dt, cam) => {
          const m = window.__dc?.mesh;
          if (!m) return false;
          cam.position.copy(eye.clone().applyQuaternion(m.quaternion).add(m.position));
          cam.lookAt(m.position.x, m.position.y + 0.6, m.position.z);
          return true;
        };
        return 1;
      })()`);
        await b.sleep(1200);
        await b.screenshot(path.join(OUT, `${TAG}_${series}_${view}.png`));
      }
    }
    // launch the car from (x, z) heading h at speed v (m/s, negative = reverse) and let it hit
    async function launch(x, z, h, v) {
      await b.eval(`(() => {
      const c = window.__dc;
      const T = window.THREE || game.THREE;
      const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ${h});
      const t = c.body.translation();
      c.body.setTranslation({ x: ${x}, y: t.y + 0.05, z: ${z} }, true);
      c.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
      c.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      const f = new T.Vector3(0, 0, 1).applyQuaternion(q);
      c.body.setLinvel({ x: f.x * ${v}, y: 0, z: f.z * ${v} }, true);
      return 1;
    })()`);
      await b.sleep(1800);
    }
    const res = {};
    // 1. wall
    const hw = Math.atan2(nx, nz);
    await b.eval(`(async () => {
    window.__dc = await game.vehicles.spawnParked(${JSON.stringify(KEY)}, { x: ${s.x}, z: ${s.z}, heading: ${hw} });
    return window.__dc ? window.__dc.typeKey : 'none';
  })()`);
    await b.sleep(1500);
    for (let i = 0; i < HITS; i++) await launch(s.x, s.z, hw, SPEED);
    res.wall = await b.eval(maxOff);
    await shots('wall');
    // 2. car: a parked car 7 m behind along the road, the test car backs into it
    const hr = Math.atan2(s.ux, s.uz);
    const bx = s.x - s.ux * 7;
    const bz = s.z - s.uz * 7;
    await b.eval(`(async () => {
    window.__dc2 = await game.vehicles.spawnParked('suv4', { x: ${bx}, z: ${bz}, heading: ${hr} });
    return 1;
  })()`);
    await b.sleep(1200);
    for (let i = 0; i < HITS; i++) await launch(s.x, s.z, hr, -SPEED);
    res.car = await b.eval(maxOff);
    await shots('car');
    const errs = [...new Set(b.errors)].filter((e) => !/favicon/.test(e));
    fs.writeFileSync(
      path.join(OUT, `${TAG}_result.json`),
      JSON.stringify(
        { key: KEY, hits: HITS, maxOffsetCm: res, errors: errs },
        null,
        1,
      ),
    );
    console.log(
      'max paint offset cm',
      JSON.stringify(res),
      'console errors',
      errs.length,
      errs.slice(0, 5),
    );
  },
);
