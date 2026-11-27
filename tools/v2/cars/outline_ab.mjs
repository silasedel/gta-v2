// Panel-edge outline check (Nov 21, lead: thick black cartoon outlines on a white sedan seen from above, ragdoll shot
// docs/v2/shots/ragdoll_nov20/city_car70_body.jpg). Spawns each key the way that test did (vehicles.spawn, color 0xd8d8d8),
// shoots it from above at 6, 9 and 12 m, by day.
//   node tools/v2/cars/outline_ab.mjs --out <dir> --keys sedan6,sedan1 [--q <url flags>] [--tag a] [--moving] [--max 400]
// --moving: the car is carried along its forward at 70 km/h (as the ragdoll test did) with the camera following it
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
const OUT = path.resolve(o.out || 'docs/v2/shots/cars_nov21/outline');
fs.mkdirSync(OUT, { recursive: true });
const keys = String(o.keys || 'sedan6').split(',');
const TAG = o.tag || 'a';

await withBrowser(
  { width: 1280, height: 800, maxSeconds: +(o.max || 400) },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q ? '&' + o.q : ''));
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      300,
    );
    await startGame(b);
    await b.eval(`(() => {
      game.timeExternal = true;
      game.timeOfDay = 9.3;
      const css = document.createElement('style');
      css.textContent = 'body > *:not(canvas) { visibility: hidden !important; }';
      document.head.appendChild(css);
      game.teleport(570, undefined, -362, 0);
      return 1;
    })()`);
    await b.sleep(10000);
    for (const k of keys) {
      const r = await b.eval(`(async () => {
        if (window.__oaV) {
          try {
            game.vehicles.remove(window.__oaV);
          } catch (e) {}
        }
        const p = game.player.position;
        const T = window.THREE || game.THREE;
        const v = await game.vehicles.spawn(${JSON.stringify(k)}, new T.Vector3(p.x + 6, p.y, p.z + 4), 0.6, { color: 0xd8d8d8 });
        window.__oaV = v;
        if (v) {
          v.ai = null;
          v.speed = 0;
        }
        if (v && ${o.moving ? 'true' : 'false'}) {
          const sp = 70 / 3.6;
          if (window.__oaHook) game.fixedHooks.splice(game.fixedHooks.indexOf(window.__oaHook), 1);
          window.__oaHook = (h) => {
            const t = v.body.translation();
            const q = v.body.rotation();
            const f = new T.Vector3(0, 0, 1).applyQuaternion(new T.Quaternion(q.x, q.y, q.z, q.w)).setY(0).normalize();
            v.body.setTranslation({ x: t.x + f.x * sp * h, y: t.y, z: t.z + f.z * sp * h }, true);
            v.body.setLinvel({ x: f.x * sp, y: 0, z: f.z * sp }, true);
            v.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
            v.speed = sp;
          };
          game.fixedHooks.push(window.__oaHook);
        }
        return v ? v.typeKey : 'none';
      })()`);
      for (const dist of [6, 9, 12]) {
        await b.eval(`(() => {
          const T = window.THREE || game.THREE;
          const eye = new T.Vector3(${dist * 0.55}, ${dist * 0.8}, ${dist * 0.3});
          game.cameraOverride = (dt, cam) => {
            const m = window.__oaV?.mesh;
            if (!m) return false;
            cam.position.copy(eye.clone().applyQuaternion(m.quaternion).add(m.position));
            cam.lookAt(m.position.x, m.position.y + 0.8, m.position.z);
            if (cam.fov !== 50) {
              cam.fov = 50;
              cam.updateProjectionMatrix();
            }
            return true;
          };
          return 1;
        })()`);
        await b.sleep(1500);
        await b.screenshot(path.join(OUT, `${k}_${TAG}_${dist}m.png`));
        console.log(k, TAG, dist, r);
      }
    }
    const errs = [...new Set(b.errors)].filter((e) => !/favicon/.test(e));
    console.log('console errors', errs.length, errs.slice(0, 8));
  },
);
