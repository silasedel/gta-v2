// Car lighting v2 check (src/vehicles/lights/carLights.js).
//   node tools/v2/cars/lights_v2.mjs --port 5247 --out <dir> [--q carlights=0] [--tag before]
// A row of four cars of different eras on the curb (1970 coupe, 1997 truck, 2008 SUV, 2022 EV), shot at night from the
// front and the rear (two braking, one signaling, one with hazards), then by day (running lights). Then night traffic from
// behind a traffic car. Prints draw calls with the lamp glows on and off and the profile of each car.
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
const OUT = path.resolve(o.out || 'docs/v2/shots/cars_nov22/lights');
fs.mkdirSync(OUT, { recursive: true });
const TAG = o.tag ? o.tag + '_' : '';
const KEYS = String(o.keys || 'coupe4,truck10,suv14,sedan4').split(',');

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
  return JSON.stringify({ x: (ax + bx) / 2 - (dz / L) * off, z: (az + bz) / 2 + (dx / L) * off, h: Math.atan2(dx, dz), ux: dx / L, uz: dz / L });
})()`;

await withBrowser(
  { width: 1280, height: 720, maxSeconds: +(o.max || 290) },
  async (b) => {
    await b.goto(
      `http://127.0.0.1:${o.port || 5247}/?mute=1` + (o.q ? '&' + o.q : ''),
    );
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      200,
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
    await b.sleep(9000);
    const spot = JSON.parse(await b.eval(SPOT));
    const info = await b.eval(`(async () => {
      const s = ${JSON.stringify(spot)};
      const keys = ${JSON.stringify(KEYS)};
      window.__row = [];
      const out = [];
      for (let i = 0; i < keys.length; i++) {
        const d = (i - (keys.length - 1) / 2) * 7.5;
        const v = await game.vehicles.spawnParked(keys[i], { x: s.x + s.ux * d, z: s.z + s.uz * d, heading: s.h });
        if (!v) continue;
        v.lampTest = {};
        window.__row.push(v);
        const p = v.spec._lightProfile || {};
        out.push(keys[i] + ' ' + v.spec.year + ' ' + (v.spec.label || '') + ' tech=' + p.tech + ' drl=' + p.drl + ' auto=' + p.auto + ' ledTail=' + p.ledTail + ' third=' + p.thirdBrake);
      }
      return out.join('\\n');
    })()`);
    await b.sleep(1500);
    console.log(
      await b.eval(
        `window.__row.map((v) => v.typeKey + ' ' + JSON.stringify(v._lt?.p || null)).join('\\n')`,
      ),
    );
    const pin = (i, st) =>
      b.eval(`(() => {
      const v = window.__row[${i}];
      if (!v) return 0;
      const s = ${JSON.stringify(st)};
      for (const k of ['lightsOn', 'braking', 'reversing'])
        if (k in s) Object.defineProperty(v, k, { configurable: true, get: () => !!s[k], set: () => {} });
        else delete v[k];
      v.lampTest = { signal: s.signal || 0 };
      if (s.health) v.health = s.health;
      return 1;
    })()`);
    // a camera off the row's middle: eye along the road axis (fwd), sideways (side), height
    const cam = (fwd, side, h, lookFwd = 0) =>
      b.eval(`(() => {
      const s = ${JSON.stringify(spot)};
      const nx = -s.uz, nz = s.ux; // toward the road center? sign checked by eye
      const ex = s.x + s.ux * ${fwd} + nx * ${side};
      const ez = s.z + s.uz * ${fwd} + nz * ${side};
      const y0 = window.__row[0]?.mesh.position.y ?? 1;
      game.cameraOverride = (dt, c) => {
        c.position.set(ex, y0 + ${h}, ez);
        c.lookAt(s.x + s.ux * ${lookFwd}, y0 + 0.2, s.z + s.uz * ${lookFwd});
        if (c.fov !== 55) { c.fov = 55; c.updateProjectionMatrix(); }
        return true;
      };
      return 1;
    })()`);
    const shot = (n) => b.screenshot(path.join(OUT, TAG + n + '.png'));
    if (o.extra) {
      // --extra: the road light shapes, a close blinker / hazard pair, and the cabin from the driver's seat
      for (let i = 0; i < 4; i++) await pin(i, { lightsOn: true });
      await cam(22, -5, 1.6, 2);
      await b.sleep(1200);
      await shot('x_night_front_pools');
      await pin(0, { lightsOn: true, braking: true });
      await pin(1, { lightsOn: true, signal: 1 });
      await pin(2, { lightsOn: true, health: 200 });
      await pin(3, { lightsOn: true, braking: true });
      await cam(-22, -5, 1.6, -2);
      await b.sleep(900);
      await shot('x_night_rear_brake_wash');
      await pin(0, { lightsOn: true, signal: -1 });
      // close on the truck (left signal) and the SUV (hazards), on and off phase
      await cam(-21, -2.6, 1.4, -9);
      for (const n of ['a', 'b', 'c', 'd', 'e', 'f']) {
        await b.sleep(120);
        await shot('x_blink_close_' + n);
        console.log(
          n,
          await b.eval(
            `window.__row.map((v) => v.typeKey + ' bl=' + (v._lt?.bl || 0).toFixed(2) + ' br=' + (v._lt?.br || 0).toFixed(2) + ' hp=' + v.health).join(' | ')`,
          ),
        );
      }
      // the player gets into the EV: dome light, then the dash glow
      const ent = await b.eval(`(() => {
        const v = window.__row[3];
        for (const k of ['lightsOn', 'braking', 'reversing']) delete v[k];
        v.lampTest = null;
        v.health = 1000;
        game.enterVehicle(v);
        const T = v.mesh.position.constructor;
        game.cameraOverride = (dt, c) => {
          const s = v.car.seats?.[0] || { x: 0.37, y: 0.5, z: -0.3 };
          v.car.shell.updateMatrix();
          const e = new T(s.x, s.y + 0.68, s.z - 0.05).applyMatrix4(v.car.shell.matrix);
          e.applyQuaternion(v.mesh.quaternion).add(v.mesh.position);
          const l = new T(s.x * 0.6, s.y + 0.35, s.z + 1.6).applyMatrix4(v.car.shell.matrix);
          l.applyQuaternion(v.mesh.quaternion).add(v.mesh.position);
          c.position.copy(e);
          c.lookAt(l);
          if (c.fov !== 70) { c.fov = 70; c.updateProjectionMatrix(); }
          return true;
        };
        return v.playerDriven ? 'in' : 'not in';
      })()`);
      console.log('enter', ent);
      await b.sleep(900);
      await shot('x_cabin_dome');
      await b.sleep(5500);
      await shot('x_cabin_dash');
      console.log(
        await b.eval(
          `(() => { const v = window.__row[3]; return 'lights=' + v.lightsOn + ' mode=' + v._lt?.mode + ' dome=' + (v._lt?.domeT || 0).toFixed(1); })()`,
        ),
      );
      const errs = [...new Set(b.errors)].filter((e) => !/favicon/.test(e));
      console.log('console errors', errs.length, errs.slice(0, 5));
      return;
    }
    // night, front: all lights on (the 1970 coupe on high beams is not pinned: low beams for all)
    for (let i = 0; i < 4; i++) await pin(i, { lightsOn: true });
    await cam(22, -5, 1.6, 2);
    await b.sleep(1200);
    await shot('night_front');
    // close front of the old and the new car
    await cam(-6, -4, 1.1, -11);
    await b.sleep(800);
    await shot('night_front_old_close');
    await cam(17.5, -4, 1.1, 11);
    await b.sleep(800);
    await shot('night_front_new_close');
    // night, rear: coupe brakes, truck signals left, SUV hazards, EV brakes
    await pin(0, { lightsOn: true, braking: true });
    await pin(1, { lightsOn: true, signal: 1 });
    await pin(2, { lightsOn: true, signal: 0, health: 200 });
    await pin(3, { lightsOn: true, braking: true });
    await cam(-22, -5, 1.6, -2);
    await b.sleep(900);
    await shot('night_rear_a');
    await b.sleep(330);
    await shot('night_rear_b');
    // draw calls of the last rendered frame, glows on and off (the glows are one Points draw)
    for (const on of [true, false]) {
      const dc = await b.eval(`(async () => {
        const g = game.scene.getObjectByName('car-lamp-glows');
        window.__glowOff = ${!on};
        const r = game.renderer;
        const n = g?.geometry.drawRange.count || 0;
        await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
        r.info.autoReset = false;
        r.info.reset();
        await new Promise((res) => requestAnimationFrame(res));
        const calls = r.info.render.calls;
        r.info.autoReset = true;
        window.__glowOff = false;
        return 'glows ' + '${on ? 'on' : 'off'}' + ' points=' + n + ' frame calls=' + calls;
      })()`);
      console.log(dc);
    }
    // day: running lights only (auto lights off, nothing pinned on)
    await b.eval(`(() => { game.timeOfDay = 13; return 1; })()`);
    for (let i = 0; i < 4; i++) await pin(i, {});
    await b.eval(`window.__row.forEach((v) => { v.health = 1000; }); 1`);
    await cam(22, -5, 1.6, 2);
    await b.sleep(1500);
    await shot('day_front');
    await pin(3, { braking: true });
    await pin(1, { signal: -1 });
    await cam(-22, -5, 1.6, -2);
    await b.sleep(900);
    await shot('day_rear');
    // dusk: auto-light cars on, manual-light cars mostly not yet
    await b.eval(`(() => { game.timeOfDay = 18.75; return 1; })()`);
    for (let i = 0; i < 4; i++) await pin(i, {});
    await cam(22, -5, 1.6, 2);
    await b.sleep(1200);
    await shot('dusk_front');
    // night traffic from behind a traffic car
    await b.eval(`(() => {
      game.timeOfDay = 21.5;
      for (const v of window.__row) { try { game.vehicles.remove(v); } catch (e) {} }
      game.cameraOverride = null;
      return 1;
    })()`);
    await b.sleep(6000);
    const tr = await b.eval(`(() => {
      const list = game.vehicles.list || game.vehicles.all || [];
      const p = game.player.position;
      let best = null, bd = 1e9;
      for (const v of list) {
        if (!v.ai || v.parked) continue;
        const d = v.mesh.position.distanceTo(p);
        if (d < bd) { bd = d; best = v; }
      }
      window.__tc = best;
      if (!best) return 'no traffic (' + list.length + ')';
      game.cameraOverride = (dt, c) => {
        const m = window.__tc.mesh;
        const T = c.position.constructor;
        const e = new T(0.6, 2.2, -10).applyQuaternion(m.quaternion).add(m.position);
        c.position.copy(e);
        const l = new T(0, 0.6, 12).applyQuaternion(m.quaternion).add(m.position);
        c.lookAt(l);
        return true;
      };
      return best.typeKey + ' ' + best.spec.year + ' d=' + bd.toFixed(0);
    })()`);
    console.log('traffic', tr);
    for (let i = 0; i < 3; i++) {
      await b.sleep(2500);
      const st = await b.eval(
        `(() => { const v = window.__tc; return v ? (v.ctrl.brake.toFixed(2) + ' bl=' + (v._lt?.bl || 0).toFixed(1) + '/' + (v._lt?.br || 0).toFixed(1) + ' spd=' + v.speed.toFixed(1)) : '-'; })()`,
      );
      console.log('traffic frame', i, st);
      await shot('night_traffic_' + i);
    }
    const errs = [...new Set(b.errors)].filter((e) => !/favicon/.test(e));
    console.log('console errors', errs.length, errs.slice(0, 5));
    console.log(info);
  },
);
