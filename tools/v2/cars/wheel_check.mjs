// Wheel / tire check in game (Nov 21, user: suv13's tires "completely screwed up"). One session:
//   node tools/v2/cars/wheel_check.mjs --out <dir> --keys suv13,suv14 [--q <url flags>] [--tag before] [--max 540]
// Each key: spawned as a drivable car (vehicles.spawn) standing still, shot from the side and the front-left three-quarter at
// 3 m, from the side at 14 m and at about 32 m with a 12 degree lens (the car's LOD1, with the wheel LOD1), then rolled at 3 m/s while turning (front wheels steered, the
// body yawing) and shot again close (<key>_<still|turn>_<side|fl|far>.png).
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
const OUT = path.resolve(o.out || 'docs/v2/shots/cars_nov21/wheels');
fs.mkdirSync(OUT, { recursive: true });
const keys = String(o.keys || 'suv13').split(',');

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
      game.teleport(407, undefined, -110, 0);
      return 1;
    })()`);
    await b.sleep(10000);
    const cam = (eye) =>
      b.eval(`(() => {
      const T = window.THREE || game.THREE;
      const v = window.__wc;
      const d = v?.car?.man?.dims || v?.def?.dims || {};
      const L = d.L || 4.6;
      const W = d.W || 1.9;
      const e = new T.Vector3(${eye});
      e.x *= W / 2 + 3;
      e.z *= L / 2 + 3;
      game.cameraOverride = (dt, c) => {
        const m = window.__wc?.mesh;
        if (!m) return false;
        c.position.copy(e.clone().applyQuaternion(m.quaternion).add(m.position));
        c.lookAt(m.position.x, m.position.y + 0.5, m.position.z);
        const fov = e.length() > 25 ? 12 : 50;
        if (c.fov !== fov) {
          c.fov = fov;
          c.updateProjectionMatrix();
        }
        return true;
      };
      return 1;
    })()`);
    for (const k of keys) {
      const r = await b.eval(`(async () => {
      if (window.__wc) {
        try {
          game.fixedHooks.splice(game.fixedHooks.indexOf(window.__wcHook), 1);
          game.vehicles.remove(window.__wc);
        } catch (e) {}
      }
      const p = game.player.position;
      const T = window.THREE || game.THREE;
      const v = game.vehicles.spawn(${JSON.stringify(k)}, new T.Vector3(p.x + 10, p.y, p.z + 6), 0.3, {});
      if (v) {
        v.ai = null;
        v.speed = 0;
      }
      window.__wc = v;
      return v ? v.typeKey : 'none';
    })()`);
      await b.sleep(1500);
      for (const [view, eye] of [
        ['side', '-1, 0.45, 0'],
        ['fl', '-0.75, 0.55, 0.75'],
        ['far', '-4.2, 1.2, 0.3'],
        ['tele', '-8, 1.4, 0.2'],
      ]) {
        await cam(eye);
        await b.sleep(900);
        await b.screenshot(
          path.join(OUT, `${o.tag ? o.tag + '_' : ''}${k}_still_${view}.png`),
        );
      }
      // roll and turn: 3 m/s along the nose, yawing 0.5 rad/s, front wheels steered
      await b.eval(`(() => {
      const v = window.__wc;
      const T = window.THREE || game.THREE;
      window.__wcHook = () => {
        if (!v || !v.body) return;
        const q = v.body.rotation();
        const f = new T.Vector3(0, 0, 1).applyQuaternion(new T.Quaternion(q.x, q.y, q.z, q.w));
        const lv = v.body.linvel();
        v.body.setLinvel({ x: f.x * 3, y: lv.y, z: f.z * 3 }, true);
        v.body.setAngvel({ x: 0, y: 0.5, z: 0 }, true);
        v.speed = 3;
        v.steer = 0.5;
        if (v.input) v.input.steer = 0.5;
      };
      game.fixedHooks.push(window.__wcHook);
      return 1;
    })()`);
      await b.sleep(1200);
      for (const [view, eye] of [
        ['side', '-1, 0.45, 0'],
        ['fl', '-0.75, 0.55, 0.75'],
      ]) {
        await cam(eye);
        await b.sleep(500);
        await b.screenshot(
          path.join(OUT, `${o.tag ? o.tag + '_' : ''}${k}_turn_${view}.png`),
        );
      }
      console.log(k, r);
    }
    const errs = [...new Set(b.errors)].filter((e) => !/favicon/.test(e));
    console.log('console errors', errs.length, errs.slice(0, 5));
  },
);
