#!/usr/bin/env node
// Water interaction frame sequences (Nov 20, user: "Nico walks waist-deep in the middle of the ocean" + interactive water,
// buoyancy, seaplanes). V2 test browser only (one Chrome, SLOTS 1).
//   node tools/v2/water/water_shots.mjs [--only wade,jump,wake,crate,car,plane] [--at x,z] [--q "&waterfx=0"] [--tag now]
// Scenes (each a few frames in docs/v2/shots/water_nov20/<tag>_<scene>_<n>.jpg, a log line per frame):
//   wade   walk from the beach into deep water: wading (slower), then swimming; no walking on the deep floor
//   jump   drop into deep water from 6 m: the entry splash
//   wake   swim along: the ripple wake behind the swimmer (camera high behind)
//   crate  a 25 kg wooden crate thrown into the water: splash, then it floats and bobs
//   car    a sedan rolls off a seawall: splash, floats nose-down, sinks with bubbles
//   plane  the Key Largo floatplane: taxi, planing, takeoff, then a water landing (autopilot)
// Report: docs/v2/reports/water-shots-<tag>.json
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const a = process.argv.slice(2),
  o = {};
for (let i = 0; i < a.length; i++)
  if (a[i].startsWith('--'))
    o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
const TAG = o.tag || 'now';
const ONLY = o.only
  ? String(o.only).split(',')
  : ['wade', 'jump', 'wake', 'crate', 'car', 'plane'];
const OUT = 'docs/v2/shots/water_nov20';
const [AX, AZ] = String(o.at || '-1000,5200')
  .split(',')
  .map(Number);
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync('docs/v2/reports', { recursive: true });
const rep = { tag: TAG, scenes: {} };

// page helpers: camera rig, key holding, water / edge finders
const PAGE = `(() => {
  const T = game.camera.position.constructor;
  window.__cam = null;
  game.cameraOverride = (dt, cam) => {
    const c = window.__cam;
    if (!c) return false;
    const f = c.follow ? c.follow() : null;
    const fx = f ? f.x : 0, fy = f ? f.y : 0, fz = f ? f.z : 0;
    cam.position.set(c.p[0] + fx, c.p[1] + fy, c.p[2] + fz);
    cam.lookAt(c.l[0] + fx, c.l[1] + fy, c.l[2] + fz);
    if (c.fov && cam.fov !== c.fov) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
    return true;
  };
  window.__keys = new Set();
  window.__key = (code, down) => {
    const K = window.__keys;
    if (down === K.has(code)) return;
    if (down) K.add(code); else K.delete(code);
    dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true }));
  };
  const c = game.city;
  const sbd = (x, z) => c.isWater(x, z) ? c.seabedDepthAt(x, z) : 0;
  // a beach / bank: land point whose line out along dir reaches water within 40 m and stays water for 60 m more
  window.__findShore = (x0, z0) => {
    for (let r = 0; r < 900; r += 10) for (let k = 0; k < 24; k++) {
      const an = k / 24 * Math.PI * 2, x = x0 + Math.sin(an) * r, z = z0 + Math.cos(an) * r;
      if (c.isWater(x, z)) continue;
      for (let d = 0; d < 24; d++) {
        const dn = d / 24 * Math.PI * 2;
        let s = 2; while (s < 40 && !c.isWater(x + Math.sin(dn) * s, z + Math.cos(dn) * s)) s += 2;
        if (s >= 40) continue;
        let ok = true;
        for (let q = s; q < s + 60; q += 6) if (!c.isWater(x + Math.sin(dn) * q, z + Math.cos(dn) * q)) { ok = false; break; }
        if (ok && (c.groundHeightAt(x, z, 0) ?? 9) < 2.5) return { x, z, an: dn, s };
      }
    }
    return null;
  };
  // deep water (>= minD m of swim floor) with open water around it
  window.__findDeep = (x0, z0, minD) => {
    for (let r = 0; r < 1500; r += 15) for (let k = 0; k < 24; k++) {
      const an = k / 24 * Math.PI * 2, x = x0 + Math.sin(an) * r, z = z0 + Math.cos(an) * r;
      if (sbd(x, z) < minD) continue;
      let ok = true;
      for (let q = 0; q < 8 && ok; q++) { const b = q / 8 * Math.PI * 2; if (sbd(x + Math.sin(b) * 25, z + Math.cos(b) * 25) < minD * 0.6) ok = false; }
      if (ok) return { x, z };
    }
    return null;
  };
  // a hard edge (seawall / dock / road end): land, then deep water within 10 m along dir
  window.__findEdge = (x0, z0) => {
    for (let r = 0; r < 1500; r += 8) for (let k = 0; k < 32; k++) {
      const an = k / 32 * Math.PI * 2, x = x0 + Math.sin(an) * r, z = z0 + Math.cos(an) * r;
      if (c.isWater(x, z)) continue;
      const gh = c.groundHeightAt(x, z, 0);
      if (!(gh > -0.1 && gh < 1.6)) continue;
      for (let d = 0; d < 16; d++) {
        const dn = d / 16 * Math.PI * 2;
        let ok = true;
        for (let q = -14; q < 0 && ok; q += 2) { const gx = x + Math.sin(dn) * q, gz = z + Math.cos(dn) * q; if (c.isWater(gx, gz) || Math.abs((c.groundHeightAt(gx, gz, 0) ?? 9) - gh) > 0.4) ok = false; }
        let s = 1; while (s < 8 && !c.isWater(x + Math.sin(dn) * s, z + Math.cos(dn) * s)) s += 1;
        if (!ok || s >= 8) continue;
        for (let q = s + 2; q < s + 26 && ok; q += 4) if (sbd(x + Math.sin(dn) * q, z + Math.cos(dn) * q) < 2.5) ok = false;
        if (ok) return { x, z, an: dn, s, gh };
      }
    }
    return null;
  };
  window.__pstate = () => { const P = game.player, p = P.position; return { x: +p.x.toFixed(1), z: +p.z.toFixed(1), feet: +p.y.toFixed(2), depth: +(P.waterDepth || 0).toFixed(2), swim: !!P.swimming, under: !!P.headUnderwater, sp: +Math.hypot(P.velocity.x, P.velocity.z).toFixed(2), sbd: +(game.city.seabedDepthAt(p.x, p.z) || 0).toFixed(2), wfx: game.water ? { sp: game.water.stats.splashes, ms: +(game.water.stats.ms || 0).toFixed(2), buoy: game.water.buoyancy?.stats } : null }; };
  return 1;
})()`;

await withBrowser(
  { width: 1280, height: 720, maxSeconds: +(o.max || 600) },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q || ''));
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      300,
    );
    if (!(await startGame(b))) console.log('WARN: title did not close');
    await b.eval(
      `(() => { game.timeExternal = true; game.timeOfDay = 13; try { game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); } catch (e) {} game.wanted?.clear?.(); if (game.police) game.police.enabled = false; return 1; })()`,
    );
    await b.eval(PAGE);
    const J = async (js) => JSON.parse(await b.eval(`JSON.stringify(${js})`));
    const settle = async (x, z, ms = 5000) => {
      await b
        .waitFor(
          `(() => { const st = game.city.streamer; return !game.teleportHolding && (!st || !st.readyAround || st.readyAround(${x}, ${z}, 150)); })()`,
          60,
        )
        .catch(() => {});
      await b.sleep(ms);
    };
    const shot = async (scene, n, info) => {
      const f = `${OUT}/${TAG}_${scene}_${String(n).padStart(2, '0')}.jpg`;
      await b.screenshot(f);
      (rep.scenes[scene] ||= []).push({ f, ...info });
      console.log(scene, n, JSON.stringify(info));
    };

    if (ONLY.includes('wade') || ONLY.includes('wake')) {
      const sh = await J(`__findShore(${AX}, ${AZ})`);
      console.log('shore', JSON.stringify(sh));
      rep.shore = sh;
      if (sh && ONLY.includes('wade')) {
        const sx = sh.x + Math.sin(sh.an) * (sh.s - 6);
        const sz = sh.z + Math.cos(sh.an) * (sh.s - 6);
        await b.eval(`(game.teleport(${sx}, undefined, ${sz}, ${sh.an}), 1)`);
        await settle(sx, sz);
        // side-on chase camera, low: the water line on the body reads well
        await b.eval(
          `(() => { const h = ${sh.an}; window.__cam = { follow: () => game.player.position, p: [Math.cos(h) * 6 - Math.sin(h) * 3, 1.8, -Math.sin(h) * 6 - Math.cos(h) * 3], l: [0, 0.6, 0], fov: 50 }; game.cameraYaw = h + Math.PI; __key('KeyW', true); return 1; })()`,
        );
        for (let i = 0; i < 12; i++) {
          await b.sleep(1700);
          await shot('wade', i, await J('__pstate()'));
        }
        await b.eval(`(__key('KeyW', false), 1)`);
      }
      if (ONLY.includes('wake')) {
        const dp = await J(`__findDeep(${AX}, ${AZ}, 3)`);
        if (dp) {
          await b.eval(`(game.teleport(${dp.x}, -1.4, ${dp.z}, 0), 1)`);
          await settle(dp.x, dp.z, 4000);
          await b.eval(
            `(() => { window.__cam = { follow: () => game.player.position, p: [0, 7, -9], l: [0, 0, 3], fov: 50 }; game.cameraYaw = Math.PI; game.cameraPitch = 0.3; __key('KeyW', true); __key('ShiftLeft', true); return 1; })()`,
          );
          for (let i = 0; i < 6; i++) {
            await b.sleep(1500);
            await shot('wake', i, await J('__pstate()'));
          }
          await b.eval(`(__key('KeyW', false), __key('ShiftLeft', false), 1)`);
        }
      }
    }

    if (ONLY.includes('jump')) {
      const dp = await J(`__findDeep(${AX}, ${AZ}, 5)`);
      console.log('deep', JSON.stringify(dp));
      if (dp) {
        await b.eval(`(game.teleport(${dp.x}, 0.5, ${dp.z}, 0), 1)`);
        await settle(dp.x, dp.z, 3000);
        await b.eval(
          `(window.__cam = { p: [${dp.x} + 7, 1.6, ${dp.z} + 5], l: [${dp.x}, 0.8, ${dp.z}], fov: 50 }, 1)`,
        );
        await b.eval(`(game.teleport(${dp.x}, 7, ${dp.z}, 0), 1)`);
        for (let i = 0; i < 8; i++) {
          await b.sleep(i < 5 ? 180 : 600);
          await shot('jump', i, await J('__pstate()'));
        }
      }
    }

    if (ONLY.includes('crate')) {
      const dp = await J(`__findDeep(${AX}, ${AZ}, 3)`);
      if (dp) {
        await b.eval(`(game.teleport(${dp.x - 30}, undefined, ${dp.z}, 0), 1)`);
        await settle(dp.x, dp.z, 3000);
        // a plain wooden crate (0.7 x 0.6 x 0.7 m, 25 kg): Rapier dynamic body, no buoyancy hint (auto-detected)
        const ok = await b.eval(`(() => {
        const w = game.world, R = game.RAPIER || window.RAPIER;
        if (!R) return 'no RAPIER';
        const rb = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(${dp.x} - 4, 2.2, ${dp.z}).setLinvel(4.5, 2.5, 0.3).setAngvel({ x: 1.5, y: 0.5, z: 2 }));
        w.createCollider(R.ColliderDesc.cuboid(0.35, 0.3, 0.35).setMass(25), rb);
        window.__crate = rb;
        return 'ok';
      })()`);
        console.log('crate', ok);
        // the drawn crate: a box mesh following the body (built from the ocean's own classes: no bundle import here)
        await b.eval(`(() => {
        const Mesh = game.env.ocean.mesh.constructor;
        const s = game.scene;
        let Box = null, Std = null;
        s.traverse((o) => { if (!Std && o.isMesh && o.material?.isMeshStandardMaterial) Std = o.material.constructor; });
        let G = game.env.ocean.mesh.geometry.constructor;
        while (G.name !== 'BufferGeometry' && Object.getPrototypeOf(G)?.name) G = Object.getPrototypeOf(G);
        const geo = new G();
        const P = [], N = [], I = [];
        const hx = 0.35, hy = 0.3, hz = 0.35;
        const faces = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
        for (const [x, y, z] of faces) {
          const u = y !== 0 ? [1, 0, 0] : [0, 1, 0], v = [y * u[2] - z * u[1], z * u[0] - x * u[2], x * u[1] - y * u[0]];
          const b = P.length / 3;
          for (const [su, sv] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
            P.push((x + u[0] * su + v[0] * sv) * hx, (y + u[1] * su + v[1] * sv) * hy, (z + u[2] * su + v[2] * sv) * hz);
            N.push(x, y, z);
          }
          I.push(b, b + 1, b + 2, b, b + 2, b + 3);
        }
        const A = game.env.ocean.mesh.geometry.getAttribute('position').constructor;
        geo.setAttribute('position', new A(new Float32Array(P), 3));
        geo.setAttribute('normal', new A(new Float32Array(N), 3));
        geo.setIndex(I);
        const mat = new Std({ color: 0x8a5a2b, roughness: 0.85 });
        const m = new Mesh(geo, mat);
        m.castShadow = true;
        s.add(m);
        game.updaters.push(() => { const t = window.__crate.translation(), r = window.__crate.rotation(); m.position.set(t.x, t.y, t.z); m.quaternion.set(r.x, r.y, r.z, r.w); });
        window.__cam = { p: [${dp.x} + 1, 2.4, ${dp.z} + 7], l: [${dp.x} - 1, 0, ${dp.z}], fov: 50 };
        return 1;
      })()`);
        for (let i = 0; i < 10; i++) {
          await b.sleep(i < 4 ? 250 : 900);
          await shot(
            'crate',
            i,
            await J(
              `(() => { const t = __crate.translation(); return { y: +t.y.toFixed(2), x: +t.x.toFixed(1), surf: +game.water?.surfaceAt(t.x, t.z).toFixed(2), buoy: game.water?.buoyancy?.stats }; })()`,
            ),
          );
        }
      }
    }

    if (ONLY.includes('car')) {
      const ed = await J(`__findEdge(${AX}, ${AZ})`);
      console.log('edge', JSON.stringify(ed));
      if (ed) {
        const bx = ed.x - Math.sin(ed.an) * 10;
        const bz = ed.z - Math.cos(ed.an) * 10;
        await b.eval(
          `(game.teleport(${bx - Math.sin(ed.an) * 8}, undefined, ${bz - Math.cos(ed.an) * 8}, ${ed.an}), 1)`,
        );
        await settle(bx, bz, 3000);
        await b.eval(`(() => {
        const T = game.camera.position.constructor, h = ${ed.an};
        const v = game.vehicles.spawn('sedan', new T(${bx}, ${ed.gh} + 0.7, ${bz}), h, { snap: false });
        window.__car = v;
        if (!v) return 0;
        v.ai = null; v.parked = false;
        window.__push = 50;
        game.updaters.push(() => { if (window.__push > 0 && v.body) { window.__push -= 1; const lv = v.body.linvel(); v.body.setLinvel({ x: Math.sin(h) * 7, y: lv.y, z: Math.cos(h) * 7 }, true); } });
        const ex = ${ed.x} + Math.sin(h) * (${ed.s} + 6), ez = ${ed.z} + Math.cos(h) * (${ed.s} + 6);
        window.__cam = { p: [ex + Math.cos(h) * 12 - Math.sin(h) * 4, 3.2, ez - Math.sin(h) * 12 - Math.cos(h) * 4], l: [ex, -0.5, ez], fov: 50 };
        return 1;
      })()`);
        for (let i = 0; i < 12; i++) {
          await b.sleep(i < 4 ? 500 : 1800);
          await shot(
            'car',
            i,
            await J(
              `(() => { const v = __car; if (!v?.body) return {}; const t = v.body.translation(); return { y: +t.y.toFixed(2), inWater: !!v.inWater, sub: +(v.submerged || 0).toFixed(2), air: v.cw ? v.cw.air.map((a) => +a.toFixed(2)) : null, sp: game.water?.stats.splashes }; })()`,
            ),
          );
        }
      }
    }

    if (ONLY.includes('plane')) {
      const AP = fs.readFileSync(
        new URL('../air/autopilot.page.js', import.meta.url),
        'utf8',
      );
      await b.eval(AP + '; 1');
      await b.eval(
        `(window.__cam = null, game.cameraOverride = null, game.teleport(-836, undefined, 5272, 0), 1)`,
      );
      await b
        .waitFor(
          `game.air && game.air.sites.find((s) => s.id === 'keylargo')?.state === 'live'`,
          120,
        )
        .catch((e) => console.log('WARN', e.message));
      await b.sleep(4000);
      const m = await J(
        `(() => { const s = game.air.sites.find((s) => s.id === 'keylargo'); const A = s?.planes[0]; window.__F = A; return A ? { x: A.S.pos.x, z: A.S.pos.z } : null; })()`,
      );
      console.log('floatplane', JSON.stringify(m));
      if (m) {
        const hd = await b.eval(
          `(() => { const A = window.__F, p = A.S.pos; let best = 0, bl = -1; for (let a = 0; a < 6.283; a += 0.13) { let l = 0; while (l < 900 && game.city.isWater(p.x + Math.sin(a) * l, p.z + Math.cos(a) * l)) l += 10; if (l > bl) { bl = l; best = a; } } A.S.q.setFromAxisAngle(p.clone().set(0, 1, 0), best); A.body?.setRotation?.(A.S.q, true); return best; })()`,
        );
        await b.eval(
          `(() => { game.player.position.set(__F.S.pos.x, 0, __F.S.pos.z); game.enterVehicle(__F); return 1; })()`,
        );
        await b.sleep(2500);
        await b.eval(
          `(() => { window.__airAP(__F, { a: [0, 0], b: [Math.sin(${hd}), Math.cos(${hd})] }, { water: true }); game.cameraOverride = (dt, cam) => { const S = __F.S, p = S.pos, v = S.vel, sp = Math.hypot(v.x, v.z) || 1; cam.position.set(p.x - v.x / sp * 14 + v.z / sp * 9, p.y + 3.5, p.z - v.z / sp * 14 - v.x / sp * 9); cam.lookAt(p.x, p.y, p.z); return true; }; return 1; })()`,
        );
        for (let i = 0; i < 16; i++) {
          await b.sleep(i < 4 ? 2000 : 1500);
          await shot(
            'plane',
            i,
            await J(
              `({ p: __ap.phase, kmh: Math.round(__F.S.vel.length() * 3.6), agl: Math.round(__F.S.agl), water: __F.S.onWater, sp: game.water?.stats.splashes })`,
            ),
          );
        }
      }
    }
    rep.errors = [...new Set(b.errors)].slice(0, 12);
    if (rep.errors.length) console.log('ERRORS', rep.errors);
  },
);
fs.writeFileSync(
  `docs/v2/reports/water-shots-${TAG}.json`,
  JSON.stringify(rep, null, 1),
);
process.exit(0);
