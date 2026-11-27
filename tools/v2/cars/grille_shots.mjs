// Car close-ups in game, day and night, one session:
//   node tools/v2/cars/grille_shots.mjs --out <dir> --keys truck2,suv4 [--views f,r,fl,rr,top] [--rear suv10] [--at x,z]
//     [--dist 3] [--both] [--dayOnly] [--nightOnly] [--q <url flags>] [--max 540]
// Each key is parked on the curb next to the player and shot from --dist m (default 3), first at 11:30, then at 21:30
// under the street lights. Views: f head-on front, r head-on rear, fl front-left three-quarter, rr rear-right
// three-quarter, top high over the front quarter (looking down on the roof and glass). Writes <out>/<key>_<day|night>_<view>.png
// and errors.json. Defaults: one front view (rear keys: rear) named <key>_<day|night>.png; --both = views f,r.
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
const OUT = path.resolve(o.out || 'docs/v2/shots/cars_nov20/grille');
fs.mkdirSync(OUT, { recursive: true });
const keys = String(o.keys || 'truck2,suv4').split(',');
const rear = new Set(String(o.rear || '').split(','));
const DIST = +(o.dist || 3);
const VIEWS = o.views ? String(o.views).split(',') : o.both ? ['f', 'r'] : null;
const at = String(o.at || '407,-110')
  .split(',')
  .map(Number);

const SPOT = `(() => {
  const g = game.city.roadGraph;
  const p = game.player.position;
  const r = g.nearestEdge ? g.nearestEdge(p.x, p.z) : null;
  const e = r?.edge || r;
  if (!e || !e.pts) return JSON.stringify({ x: p.x + 4, z: p.z, h: 0 });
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
  const off = (e.width || 10) / 2 - 1.3;
  return JSON.stringify({ x: (ax + bx) / 2 - (dz / L) * off, z: (az + bz) / 2 + (dx / L) * off, h: Math.atan2(dx, dz) });
})()`;

// camera eye and look point in the car frame (x left, y up, z forward), from length L, width W, height H and distance D
const CAM = {
  f: 'eye: [0.25, H * 0.5, L / 2 + D], look: [0, H * 0.4, L * 0.45]',
  r: 'eye: [-0.25, H * 0.5, -(L / 2 + D)], look: [0, H * 0.4, -L * 0.45]',
  fl: 'eye: [W / 2 + D * 0.75, H * 0.65, L / 2 + D * 0.55], look: [0, H * 0.4, L * 0.2]',
  rr: 'eye: [-(W / 2 + D * 0.75), H * 0.65, -(L / 2 + D * 0.55)], look: [0, H * 0.4, -L * 0.2]',
  top: 'eye: [W / 2 + 0.6, H + 2.4, L * 0.1], look: [0, H * 0.7, L * 0.05]',
};

await withBrowser(
  { width: 1280, height: 800, maxSeconds: +(o.max || 540) },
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
      game.teleport(${at[0]}, undefined, ${at[1]}, 0);
      return 1;
    })()`);
    await b.sleep(10000);
    const spot = JSON.parse(await b.eval(SPOT));
    const passes = [
      [11.5, 'day'],
      [21.5, 'night'],
    ].filter(
      ([, t]) => !(o.dayOnly && t === 'night') && !(o.nightOnly && t === 'day'),
    );
    for (const [tod, tag] of passes) {
      await b.eval(`game.timeOfDay = ${tod}`);
      await b.sleep(1500);
      for (const k of keys) {
        const r = await b.eval(`(async () => {
          if (window.__gsV) {
            try {
              game.vehicles.remove(window.__gsV);
            } catch (e) {}
          }
          const v = await game.vehicles.spawnParked(${JSON.stringify(k)}, { x: ${spot.x}, z: ${spot.z}, heading: ${spot.h} });
          window.__gsV = v;
          game.teleport(${spot.x} + 9 * Math.cos(${spot.h}), undefined, ${spot.z} - 9 * Math.sin(${spot.h}), 0);
          return v ? v.typeKey : 'none';
        })()`);
        const views = VIEWS || [rear.has(k) ? 'r' : 'f'];
        for (const view of views) {
          await b.eval(`(() => {
          const T = window.THREE || game.THREE;
          const v = window.__gsV;
          const dims = v?.car?.manifest?.dims || v?.def?.dims || {};
          const L = dims.L || 4.6;
          const W = dims.W || 1.9;
          const H = dims.H || 1.5;
          const D = ${DIST};
          const c = { ${CAM[view] || CAM.f} };
          const eye = new T.Vector3(...c.eye);
          const look = new T.Vector3(...c.look);
          game.cameraOverride = (dt, cam) => {
            const m = window.__gsV?.mesh;
            if (!m) return false;
            cam.position.copy(eye.clone().applyQuaternion(m.quaternion).add(m.position));
            cam.lookAt(look.clone().applyQuaternion(m.quaternion).add(m.position));
            if (cam.fov !== 50) {
              cam.fov = 50;
              cam.updateProjectionMatrix();
            }
            return true;
          };
          return 1;
        })()`);
          await b.sleep(VIEWS ? 1400 : 2200);
          const suffix = VIEWS ? '_' + view : '';
          await b.screenshot(path.join(OUT, `${k}_${tag}${suffix}.png`));
          console.log(tag, k + suffix, r);
        }
      }
    }
    const errs = [...new Set(b.errors)].filter((e) => !/favicon/.test(e));
    fs.writeFileSync(
      path.join(OUT, 'errors.json'),
      JSON.stringify(errs, null, 1),
    );
    console.log('console errors', errs.length, errs.slice(0, 8));
  },
);
