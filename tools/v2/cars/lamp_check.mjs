// Night lamp check (Nov 21, user: "some cars have the grille or front part light up rather than the actual lights").
//   node tools/v2/cars/lamp_check.mjs --out <dir> --keys a,b [--tag before] [--q <url flags>] [--max 540]
// Each key is parked on the curb at 21:30 with its lamp state pinned (lightsOn, then braking, then reversing) and shot:
// f (headlights, head-on), fl (headlights, front three-quarter), rb (rear, brake + tail), rr (rear, reverse lights).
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
const OUT = path.resolve(o.out || 'docs/v2/shots/cars_nov21/lamps');
fs.mkdirSync(OUT, { recursive: true });
const keys = String(o.keys || 'suv15').split(',');
const TAG = o.tag ? o.tag + '_' : '';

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
  const off = (e.width || 10) / 2 - 1.3;
  return JSON.stringify({ x: (ax + bx) / 2 - (dz / L) * off, z: (az + bz) / 2 + (dx / L) * off, h: Math.atan2(dx, dz) });
})()`;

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
      game.timeOfDay = 21.5;
      const css = document.createElement('style');
      css.textContent = 'body > *:not(canvas) { visibility: hidden !important; }';
      document.head.appendChild(css);
      game.teleport(407, undefined, -110, 0);
      return 1;
    })()`);
    await b.sleep(10000);
    const spot = JSON.parse(await b.eval(SPOT));
    // pin a lamp state: the per-frame lamp update reads these and cannot overwrite them
    const pin = (state) =>
      b.eval(`(() => {
      const v = window.__lc;
      if (!v) return 0;
      const s = ${JSON.stringify(state)};
      for (const k of ['lightsOn', 'braking', 'reversing'])
        Object.defineProperty(v, k, { configurable: true, get: () => !!s[k], set: () => {} });
      return 1;
    })()`);
    const cam = (eye) =>
      b.eval(`(() => {
      const T = window.THREE || game.THREE;
      const v = window.__lc;
      const d = v?.car?.man?.dims || {};
      const L = d.L || 4.6;
      const W = d.W || 1.9;
      const H = d.H || 1.5;
      const e = new T.Vector3(${eye});
      e.x *= W / 2 + 2.6;
      e.y *= H;
      e.z *= L / 2 + 2.6;
      game.cameraOverride = (dt, c) => {
        const m = window.__lc?.mesh;
        if (!m) return false;
        c.position.copy(e.clone().applyQuaternion(m.quaternion).add(m.position));
        c.lookAt(m.position.x, m.position.y + H * 0.4, m.position.z);
        if (c.fov !== 50) {
          c.fov = 50;
          c.updateProjectionMatrix();
        }
        return true;
      };
      return 1;
    })()`);
    for (const k of keys) {
      const r = await b.eval(`(async () => {
      if (window.__lc) {
        try {
          game.vehicles.remove(window.__lc);
        } catch (e) {}
      }
      const v = await game.vehicles.spawnParked(${JSON.stringify(k)}, { x: ${spot.x}, z: ${spot.z}, heading: ${spot.h} });
      window.__lc = v;
      return v ? v.typeKey : 'none';
    })()`);
      if (r === 'none') {
        console.log(k, 'none');
        continue;
      }
      await b.sleep(1200);
      for (const [view, eye, state] of [
        ['f', '0.05, 0.55, 1', { lightsOn: true }],
        ['fl', '0.75, 0.6, 0.75', { lightsOn: true }],
        ['rb', '-0.05, 0.6, -1', { lightsOn: true, braking: true }],
        ['rr', '-0.05, 0.6, -1', { lightsOn: true, reversing: true }],
      ]) {
        await pin(state);
        await cam(eye);
        await b.sleep(900);
        await b.screenshot(path.join(OUT, `${TAG}${k}_${view}.png`));
      }
      console.log(k, r);
    }
    const errs = [...new Set(b.errors)].filter((e) => !/favicon/.test(e));
    console.log('console errors', errs.length, errs.slice(0, 5));
  },
);
