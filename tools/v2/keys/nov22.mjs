#!/usr/bin/env node
// Nov 22 house fixes (Free Roam start, yard vehicles, canal water, dock, fence): one boot through the real menu's Free Roam,
// a state probe, then fixed cameras.
//   perl -e 'alarm shift; exec @ARGV' 200 node tools/v2/keys/nov22.mjs --tag before [--only a,b] [--port 5247] [--eval file.js]
// spots (tools/v2/keys/spots_nov22.json): { eye:[x,y,z], look:[x,y,z], world?:bool, fov? } house-local (nicoHouse.toWorld) unless world
// -> docs/v2/shots/keys_nov22/<tag>_<id>.jpg, docs/v2/reports/keys_nov22_<tag>.json
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--')) {
    const k = a[i].slice(2);
    o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
  }
}
const TAG = o.tag || 'probe';
const DIR = path.resolve('docs/v2/shots/keys_nov22');
fs.mkdirSync(DIR, { recursive: true });
const SPOTS = JSON.parse(
  fs.readFileSync('tools/v2/keys/spots_nov22.json', 'utf8'),
);
const only = o.only ? String(o.only).split(',') : Object.keys(SPOTS);
const URL = `http://127.0.0.1:${o.port || 5247}/?mute=1&menu=1${o.q || ''}`;
const rep = { tag: TAG, when: new Date().toISOString() };

// what Free Roam starts as: the active character, Mari's double, the yard vehicles (house-local positions)
const PROBE = `JSON.stringify((() => {
  const T = game.THREE;
  const NH = game.nicoHouse;
  const inv = NH.group.matrixWorld.clone().invert();
  const loc = (p) => { if (!p) return null; const v = new T.Vector3(p.x, p.y ?? 0, p.z).applyMatrix4(inv); return [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)]; };
  const P = game.player;
  const C = game.characters;
  const vs = (game.vehicles?.list || game.vehicles?.all || []).filter?.((v) => v && v.position && Math.hypot(v.position.x - P.position.x, v.position.z - P.position.z) < 80) || [];
  return {
    active: C?.active,
    chars: C?.list,
    mariDebug: C?.debug?.(),
    player: loc(P.position),
    playerWorld: [P.position.x, P.position.y, P.position.z].map((n) => +n.toFixed(2)),
    inVehicle: !!P.state?.inVehicle,
    vehicles: vs.map((v) => ({ key: v.typeKey, at: loc(v.position), locked: v.locked, util: v.utilitySpot || null })),
    utilPlaced: (game.vehicles?.utilitySpots?.placed || []).map((v) => ({ key: v.typeKey, at: loc(v.position) })),
  };
})())`;

await withBrowser(
  { width: 1280, height: 720, maxSeconds: +(o.max || 230) },
  async (b) => {
    await b.goto(URL);
    try {
      await b.waitFor(GAME_READY + ' && !!game.frontEnd?.quick', 300);
    } catch (e) {
      console.log(
        'BOOT FAILED',
        [...new Set(b.errors)].slice(0, 12).join('\n'),
      );
      console.log(
        await b.eval(
          'JSON.stringify({ g: !!window.game, ready: window.game?.ready, v2: !!window.game?.v2, fe: !!window.game?.frontEnd })',
        ),
      );
      throw e;
    }
    await b.sleep(1000);
    await b.eval('game.frontEnd.quick.openMenu()');
    await b.sleep(1500);
    // --asmari: the bug's state (an old save with Mari as the player and her double left at the house) before Free Roam
    if (o.asmari) {
      const r = await b.eval(`(async () => {
        const C = game.characters;
        await C.ready();
        C.locked = false;
        await C.switchTo('mari', { instant: true });
        const NH = game.nicoHouse;
        const w = NH.anchors?.spawnYard?.pos;
        if (w) C.stage('nico', { x: w.x, z: w.z, heading: 0 });
        return C.active.id;
      })()`);
      console.log('asmari', r);
    }
    await b.eval(`game.frontEnd.quick.choose('freeroam')`);
    await b.waitFor(
      '!game.ui.title && !game.frontEnd.active && document.getElementById("ps-hud")?.classList.contains("live") && !!game.nicoHouse',
      150,
    );
    await b.sleep(+(o.settle || 7000));
    rep.probe = JSON.parse(await b.eval(PROBE));
    console.log('probe', JSON.stringify(rep.probe));
    if (!o.noplayer) {
      await b.screenshot(path.join(DIR, `${TAG}_player.jpg`), {
        format: 'jpeg',
        quality: 84,
      });
    }
    // --drive atv1,utv2: walk up to each yard vehicle, F to get in, W for 3 s, F to get out
    if (o.drive) {
      rep.drive = {};
      for (const key of String(o.drive).split(',')) {
        const ok = await b.eval(`(() => {
          const v = game.vehicles.list.find((c) => c.typeKey === '${key}' && c.utilitySpot);
          if (!v) return 'none';
          window.__dv = v;
          const p = v.body.translation();
          const q = v.body.rotation();
          const Q = new game.THREE.Quaternion(q.x, q.y, q.z, q.w);
          const side = new game.THREE.Vector3(1.4, 0, 0).applyQuaternion(Q);
          game.teleport(p.x + side.x, null, p.z + side.z, 0);
          return 'ok';
        })()`);
        if (ok !== 'ok') {
          rep.drive[key] = ok;
          continue;
        }
        await b.sleep(800);
        await b.key('KeyF', true, 'f');
        await b.sleep(120);
        await b.key('KeyF', false, 'f');
        await b.sleep(2500);
        const p0 = await b.eval(
          `JSON.stringify({ inV: !!game.player.state.inVehicle, same: game.player.state.vehicle === window.__dv, p: [window.__dv.body.translation().x, window.__dv.body.translation().z] })`,
        );
        await b.key('KeyW', true, 'w');
        await b.sleep(3000);
        await b.screenshot(path.join(DIR, `${TAG}_drive_${key}.jpg`), {
          format: 'jpeg',
          quality: 84,
        });
        await b.key('KeyW', false, 'w');
        await b.sleep(1500);
        const p1 = await b.eval(
          `JSON.stringify({ p: [window.__dv.body.translation().x, window.__dv.body.translation().z], kmh: window.__dv.speedKmh })`,
        );
        await b.key('KeyF', true, 'f');
        await b.sleep(120);
        await b.key('KeyF', false, 'f');
        await b.sleep(2500);
        const out = await b.eval('!game.player.state.inVehicle');
        const a0 = JSON.parse(p0);
        const a1 = JSON.parse(p1);
        rep.drive[key] = {
          entered: a0.inV && a0.same,
          moved: +Math.hypot(a1.p[0] - a0.p[0], a1.p[1] - a0.p[1]).toFixed(1),
          exited: out,
        };
        console.log('drive', key, JSON.stringify(rep.drive[key]));
      }
    }
    if (o.eval) {
      const r = await b.eval(fs.readFileSync(o.eval, 'utf8'));
      rep.eval = r;
      console.log('eval', typeof r === 'string' ? r : JSON.stringify(r));
    }
    await b.eval(
      `(() => { const st = document.createElement('style'); st.textContent = 'body * { visibility: hidden !important; } canvas.k22 { visibility: visible !important; }'; document.head.appendChild(st); game.renderer.domElement.classList.add('k22'); game.timeExternal = true; game.timeOfDay = 11; try { game.weather?.set?.('clear', { instant: true }); } catch (e) {} return 1; })()`,
    );
    for (const id of only) {
      const s = SPOTS[id];
      if (!s) continue;
      await b.eval(`(() => { const s = ${JSON.stringify(s)}; const NH = game.nicoHouse; const T = game.THREE;
        const V = (p) => s.world ? new T.Vector3(...p) : NH.toWorld(new T.Vector3(...p));
        const eye = V(s.eye), look = V(s.look);
        { ${s.eval || ''} }
        game.cameraOverride = (dt, cam) => { cam.position.copy(eye); cam.lookAt(look); const f = s.fov || 55; if (cam.fov !== f) { cam.fov = f; cam.updateProjectionMatrix(); } return true; };
        return 1; })()`);
      await b.sleep(+(o.wait || 2500));
      await b.screenshot(path.join(DIR, `${TAG}_${id}.jpg`), {
        format: 'jpeg',
        quality: 84,
      });
      console.log('shot', id);
    }
    rep.errors = [...new Set(b.errors)].slice(0, 20);
    if (rep.errors.length) console.log('ERRORS', rep.errors.join('\n'));
  },
);
fs.mkdirSync('docs/v2/reports', { recursive: true });
fs.writeFileSync(
  `docs/v2/reports/keys_nov22_${TAG}.json`,
  JSON.stringify(rep, null, 1),
);
