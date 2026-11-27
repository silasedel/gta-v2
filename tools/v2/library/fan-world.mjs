#!/usr/bin/env node
// Ceiling fan (Nov 21 inbox model) in the game world: Nico's living room and bedroom, a generated house's porch near the
// Keys spawn, Low Tide Lola's bar. "after" saves the cameras (docs/v2/shots/inbox_nov21/fan_world_cams.json), "before"
// boots with ?libswap=0 (the code fans) and reuses them.   node tools/v2/library/fan-world.mjs after|before [--only nico,porch]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const a = process.argv.slice(2),
  MODE = a[0] === 'before' ? 'before' : 'after',
  ONLY = a.includes('--only') ? a[a.indexOf('--only') + 1].split(',') : null;
const D = 'docs/v2/shots/inbox_nov21',
  CAMS = `${D}/fan_world_cams.json`;
fs.mkdirSync(D, { recursive: true });
const cams = fs.existsSync(CAMS)
  ? JSON.parse(fs.readFileSync(CAMS, 'utf8'))
  : {};
const want = (k) => !ONLY || ONLY.includes(k);

// world camera from points in the frame of the object named `name` (its parent's local frame)
const LOCAL = (name, cam, look) => `(() => {
  const o = game.scene.getObjectByName(${JSON.stringify(name)}); if (!o) return '';
  const p = o.parent; p.updateMatrixWorld(true); const V = o.position.constructor;
  const c = p.localToWorld(new V(${cam})), l = p.localToWorld(new V(${look}));
  return JSON.stringify({ cam: c.toArray(), look: l.toArray() }); })()`;
// nearest porch fan instance to the player: camera out front of the porch (the house's +Z), a little low
const PORCH = `(() => {
  let best = null; const pp = game.player.position;
  game.scene.traverse((o) => { if (!o.isInstancedMesh || !/^porch-fan:body/.test(o.name)) return;
    const A = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) { const e = A.subarray(i * 16, i * 16 + 16);
      const d = Math.hypot(e[12] - pp.x, e[14] - pp.z); if (!best || d < best.d) best = { d, x: e[12], y: e[13], z: e[14], fx: e[8], fz: e[10] }; } });
  if (!best) return '';
  const { x, y, z, fx, fz } = best;
  return JSON.stringify({ cam: [x + fx * 2.3 + fz * 0.7, y - 0.85, z + fz * 2.3 - fx * 0.7], look: [x, y + 0.1, z], d: best.d }); })()`;

async function shoot(b, k, C, fov = 55) {
  await b.eval(
    `(() => { game.cameraOverride = (dt, cam) => { cam.position.set(${C.cam}); cam.lookAt(${C.look}); if (cam.fov !== ${fov}) { cam.fov = ${fov}; cam.updateProjectionMatrix(); } return true; }; return 1; })()`,
  );
  await b.sleep(2500);
  await b.screenshot(`${D}/fan_${k}_${MODE}.jpg`);
  console.log('shot', k, MODE);
}
async function goTo(b, x, z) {
  await b.eval(`game.cameraOverride = null`);
  await b.eval(`game.teleport(${x}, undefined, ${z}, 0)`);
  await b.sleep(14000);
}

await withBrowser({ width: 1280, height: 800, maxSeconds: 1200 }, async (b) => {
  await b.goto(
    'http://127.0.0.1:5200/?mute=1' + (MODE === 'before' ? '&libswap=0' : ''),
  );
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 480);
  if (!(await startGame(b))) console.log('WARN: title did not close');
  await b.eval(
    `(() => { const t = document.getElementById('title'); if (t) t.style.display = 'none'; game.timeExternal = true; game.timeOfDay = 13; game.weather?.set?.('clear', { instant: true }); window.__spawn = { x: game.player.position.x, z: game.player.position.z }; return 1; })()`,
  );
  await b.sleep(10000);
  // Nico's house (r8): living room fan at house-local (3.35, -7.0), bedroom fan over the bedroom's middle (-4.55, -9.08)
  if (want('nico')) {
    const nh = await b.eval(
      `(() => { const n = game.nicoHouse; const p = n?.center || n?.group?.position || n?.position; return p ? JSON.stringify([p.x, p.z]) : ''; })()`,
    );
    console.log('nico house at', nh);
    if (nh) {
      const [x, z] = JSON.parse(nh);
      await goTo(b, x, z);
    }
    for (const [k, cam, look] of [
      ['nico_living', '4.9, 5.2, -5.0', '3.35, 6.95, -7.0'],
      ['nico_bedroom', '-3.35, 5.2, -8.07', '-4.55, 6.22, -9.07'],
    ]) {
      if (MODE === 'after' || !cams[k]) {
        const r = await b.eval(LOCAL('r8_fan', cam, look));
        if (r) cams[k] = JSON.parse(r);
      }
      if (cams[k]) await shoot(b, k, cams[k], 62);
      else console.log('no camera for', k);
    }
  }
  if (want('porch')) {
    await goTo(b, `window.__spawn.x`, `window.__spawn.z`);
    if (MODE === 'after') {
      let r = '';
      for (let t = 0; t < 4 && !r; t++) {
        r = await b.eval(PORCH);
        if (!r) await b.sleep(5000);
      }
      console.log('porch fan', r);
      if (r) cams.porch = JSON.parse(r);
    }
    if (cams.porch) await shoot(b, 'porch', cams.porch, 50);
  }
  if (want('keysbar')) {
    const kb = await b.eval(
      `(() => { const k = game.keysBar; return k?.position ? JSON.stringify([k.position.x, k.position.z]) : ''; })()`,
    );
    console.log('keys bar at', kb);
    if (kb) {
      const [x, z] = JSON.parse(kb);
      await goTo(b, x + 6, z + 6);
      const r = await b.eval(`(() => {
        const g = game.keysBar.group; g.updateMatrixWorld(true); const V = g.position.constructor;
        const c = g.localToWorld(new V(2.3, 2.2, -0.4)), l = g.localToWorld(new V(3.9, 2.85, 0.85));
        return JSON.stringify({ cam: c.toArray(), look: l.toArray() }); })()`);
      if (MODE === 'after' || !cams.keysbar) cams.keysbar = JSON.parse(r);
      await shoot(b, 'keysbar', cams.keysbar, 60);
    }
  }
  fs.writeFileSync(CAMS, JSON.stringify(cams, null, 1));
  console.log(
    'perf',
    await b.eval(
      `JSON.stringify({ calls: game.renderer?.info?.render?.calls, tris: game.renderer?.info?.render?.triangles, porchFans: (() => { let n = 0; game.scene.traverse((o) => { if (o.isInstancedMesh && /^porch-fan:blades/.test(o.name)) n += o.count; }); return n; })() })`,
    ),
  );
  const errs = [...new Set(b.errors)];
  console.log('CONSOLE ERRORS', errs.length, errs.slice(0, 8).join('\n'));
});
