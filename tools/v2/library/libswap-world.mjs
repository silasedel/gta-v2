#!/usr/bin/env node
// libswap (Nov 21): before / after shots of the world props that became the user's library models (Keys spawn street:
// kettle grill, propane, crossarm poles, dumpster pair, porch chairs and potted palms; South Beach lifeguard tower; window AC
// units and roof dishes in the city). "after" finds each model's instances and saves the cameras
// (docs/v2/shots/libswap_nov21/world_cams.json); "before" boots with ?libswap=0 (code-built props) and reuses them.
//   node tools/v2/library/libswap-world.mjs after|before [--only grill,hut]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const a = process.argv.slice(2),
  MODE = a[0] === 'before' ? 'before' : 'after',
  ONLY = a.includes('--only') ? a[a.indexOf('--only') + 1].split(',') : null;
const D = 'docs/v2/shots/libswap_nov21',
  CAMS = `${D}/world_cams.json`;
fs.mkdirSync(D, { recursive: true });
const cams = fs.existsSync(CAMS)
  ? JSON.parse(fs.readFileSync(CAMS, 'utf8'))
  : {};
// shot -> where to look for it (teleport, instanced mesh name or lotProps model) and how to frame it
const PLAN = [
  {
    k: 'grill',
    at: 'spawn',
    im: 'lib-grill_kettle',
    fd: 2.2,
    ch: 1.3,
    lh: 0.6,
  },
  {
    k: 'propane',
    at: 'spawn',
    im: 'lib-propane_tank',
    fd: 1.8,
    ch: 1.1,
    lh: 0.35,
  },
  {
    k: 'upole',
    at: 'spawn',
    im: 'lib-upole_cross',
    fd: 12,
    ch: 6.0,
    lh: 7.5,
    side: 5,
  },
  {
    k: 'dumpster',
    at: 'spawn',
    im: 'lib-dumpster',
    fd: 6.5,
    ch: 3.2,
    lh: 0.7,
    side: -2.5,
  },
  {
    k: 'porch',
    at: 'spawn',
    lot: 'wicker_chair',
    fd: 3.2,
    ch: 2.0,
    lh: 0.5,
    side: 1.2,
  },
  {
    k: 'hut',
    at: [2398, 660],
    kit: 'lifeguard_hut',
    fd: 13,
    ch: 3.5,
    lh: 2.4,
    side: 6,
  },
  {
    k: 'window_ac',
    at: [-660, -55],
    im: 'lib-window_ac',
    fd: 6,
    ch: 2.5,
    lh: -1,
    side: 2,
  },
  {
    k: 'roof_dish',
    at: [-660, -55],
    im: 'lib-sat_dish',
    fd: 8,
    ch: 3,
    lh: 0.4,
    side: 3,
  },
];
const FIND = (P) => `(() => {
  const P = ${JSON.stringify(P)}, pp = game.player.position, out = [];
  const add = (x, y, z, yaw, s) => out.push({ x, y, z, yaw, s, d: Math.hypot(x - pp.x, z - pp.z) });
  const fromIM = (o) => { const w = o.matrixWorld.elements, A = o.instanceMatrix.array;
    for (let i = 0; i < o.count; i++) { const e = A.subarray(i * 16, i * 16 + 16);
      const x = w[0] * e[12] + w[4] * e[13] + w[8] * e[14] + w[12], y = w[1] * e[12] + w[5] * e[13] + w[9] * e[14] + w[13], z = w[2] * e[12] + w[6] * e[13] + w[10] * e[14] + w[14];
      const s = Math.hypot(e[8], e[9], e[10]); if (s < 1e-6) continue; add(x, y, z, Math.atan2(e[8], e[10]), s); } };
  if (P.im) game.scene.traverse((o) => { if (o.isInstancedMesh && o.name === P.im) fromIM(o); });
  if (P.kit) { const g = game.city?.streetKit?.parts?.[P.kit]?.[0]?.geometry; if (g) game.scene.traverse((o) => { if (o.isInstancedMesh && o.geometry === g) fromIM(o); }); }
  const LP = game.lotProps; if (P.lot && LP && LP.owners) for (const [own, its] of LP.owners) for (const it of its) if (it.name === P.lot) add(it.x, it.y, it.z, it.ry, it.s);
  out.sort((a, b) => a.d - b.d); return JSON.stringify(out.slice(0, 3)); })()`;
await withBrowser({ width: 1280, height: 800, maxSeconds: 1500 }, async (b) => {
  await b.goto(
    'http://127.0.0.1:5200/?mute=1' + (MODE === 'before' ? '&libswap=0' : ''),
  );
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 480);
  if (!(await startGame(b))) console.log('WARN: title did not close');
  await b.eval(
    `(async () => { const t = document.getElementById('title'); if (t) t.style.display = 'none'; game.timeExternal = true; game.timeOfDay = 11; game.weather?.set?.('clear', { instant: true }); window.__lotProps = (await import('/src/world/props/lotProps.v2.js')).lotProps; window.__spawn = { x: game.player.position.x, z: game.player.position.z }; return 1; })()`,
  );
  await b.sleep(8000);
  console.log(
    'lib meshes',
    await b.eval(
      `JSON.stringify((() => { const k = {}; game.scene.traverse((o) => { if (o.isInstancedMesh && /^lib-/.test(o.name)) k[o.name] = (k[o.name] || 0) + o.count; }); return k; })())`,
    ),
  );
  let here = 'spawn';
  for (const P of PLAN) {
    if (ONLY && !ONLY.includes(P.k)) continue;
    const key = JSON.stringify(P.at);
    if (key !== JSON.stringify(here)) {
      await b.eval(`game.cameraOverride = null`);
      if (P.at === 'spawn')
        await b.eval(
          `game.teleport(window.__spawn.x, undefined, window.__spawn.z, 0)`,
        );
      else await b.eval(`game.teleport(${P.at[0]}, undefined, ${P.at[1]}, 0)`);
      here = P.at;
      await b.sleep(14000);
    }
    let C = cams[P.k];
    if (MODE === 'after') {
      let L = [];
      for (let t = 0; t < 4 && !L.length; t++) {
        L = JSON.parse((await b.eval(FIND(P))) || '[]');
        if (!L.length) await b.sleep(5000);
      }
      console.log(P.k, 'found', JSON.stringify(L.slice(0, 2)));
      if (!L.length) continue;
      const o = L[0],
        fx = Math.sin(o.yaw),
        fz = Math.cos(o.yaw),
        rx = Math.cos(o.yaw),
        rz = -Math.sin(o.yaw),
        sd = P.side || 0.6;
      C = cams[P.k] = {
        cam: [o.x + fx * P.fd + rx * sd, o.y + P.ch, o.z + fz * P.fd + rz * sd],
        look: [o.x, o.y + (P.lh < 0 ? 0.2 : P.lh), o.z],
        tp: [o.x + fx * 14, o.z + fz * 14],
      };
      fs.writeFileSync(CAMS, JSON.stringify(cams, null, 1));
    }
    if (!C) {
      console.log('no camera for', P.k);
      continue;
    }
    await b.eval(
      `(() => { game.cameraOverride = (dt, cam) => { cam.position.set(${C.cam}); cam.lookAt(${C.look}); if (cam.fov !== 45) { cam.fov = 45; cam.updateProjectionMatrix(); } return true; }; return 1; })()`,
    );
    await b.sleep(2500);
    await b.screenshot(`${D}/${P.k}_${MODE}.jpg`);
    console.log('shot', P.k, MODE);
  }
  // story sets: the prison dayroom TV and the counselor's clock (prison.js / prisonOffice.js), the florist's buckets
  if (!ONLY || ONLY.includes('sets')) {
    await b.eval(`game.cameraOverride = null`);
    const setCam = async (name, cam, look) => {
      await b.eval(
        `(() => { const r = window.__set.root; r.updateMatrixWorld(true); const c = r.localToWorld(new r.position.constructor(${cam})), l = r.localToWorld(new r.position.constructor(${look})); game.cameraOverride = (dt, cam) => { cam.position.copy(c); cam.lookAt(l); if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); } return true; }; return 1; })()`,
      );
      await b.sleep(2500);
      await b.screenshot(`${D}/${name}_${MODE}.jpg`);
      console.log('shot', name, MODE);
    };
    console.log(
      'prison',
      await b.eval(
        `(async () => { const m = await import('/src/story/sets/prison.js'); window.__set = await m.acquirePrisonSet(game, 'full'); const r = window.__set.root; const p = r.localToWorld(new r.position.constructor(6.4, 0.1, -3.5)); game.teleport(p.x, p.y, p.z, Math.PI); return [p.x | 0, p.y | 0, p.z | 0].join(','); })()`,
      ),
    );
    await b.sleep(6000);
    await setCam('prison_tv', '6.0, 1.75, -3.6', '6.4, 2.12, -6.0');
    await setCam('office_clock', '31.6, 1.95, 0.1', '30.22, 2.28, -0.6');
    await b.eval(`game.cameraOverride = null`);
    console.log(
      'florist',
      await b.eval(
        `(async () => { const m = await import('/src/story/sets/florist.js'); game.teleport(window.__spawn.x, undefined, window.__spawn.z, 0); await new Promise((r) => setTimeout(r, 4000)); const pp = game.player.position; const f = await m.openFlorist({ game, track() {} }, { x: pp.x + 8, z: pp.z + 8, heading: 0 }); window.__set = f; return 'ok'; })()`,
      ),
    );
    await b.sleep(6000);
    await setCam('florist_buckets', '0.2, 1.3, 2.6', '0.0, 0.35, 0.3');
  }
  console.log(
    'perf',
    await b.eval(
      `JSON.stringify({ calls: game.renderer?.info?.render?.calls, tris: game.renderer?.info?.render?.triangles })`,
    ),
  );
  const errs = [...new Set(b.errors)];
  console.log('CONSOLE ERRORS', errs.length, errs.slice(0, 8).join('\n'));
});
