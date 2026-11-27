#!/usr/bin/env node
// Strip-mall checks: (1) walk from the lot through the curb-cut landing into the hosted payday interior the way a player
// does (W held, camera behind her) and report whether she ends up inside the store; (2) physical heights (Rapier ray down)
// across the walk, landing, flares, asphalt and apron, so nothing floats and the poured surfaces are where the meshes are.
//   node tools/v2/strip/walkin.mjs [--shot docs/v2/shots/strip_nov21/after_walkin.png]
import { withBrowser, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const SHOT = a.includes('--shot') ? a[a.indexOf('--shot') + 1] : null;

await withBrowser({ width: 1280, height: 720, maxSeconds: 420 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await startGame(b);
  await b.eval(`(async () => {
    const B = await import('/src/story/sets/robberyBlock.js'); window.__B = B;
    game.timeExternal = true; game.timeOfDay = 15.5;
    const s = B.P(0.3, 9.6, Math.PI); game.teleport(s.x, undefined, s.z, s.heading);
    try { game.interiorsV2?.pin?.(__B.SHOP_LOT, true); } catch (e) {}
    return 1; })()`);
  for (let i = 0; i < 90; i++) {
    if (await b.eval(`!!(__B.findStore(game, __B.SHOP_LOT)?.built?.ready && game.stripMall?.info?.()?.some((x) => x.tris))`)) break;
    await b.sleep(1000);
  }
  await b.sleep(3000);
  const heights = await b.eval(`(() => {
    const R = game.RAPIER, W = game.world;
    const hy = (u, v) => { const p = __B.P(u, v); const ray = new R.Ray({ x: p.x, y: 2.5, z: p.z }, { x: 0, y: -1, z: 0 });
      const h = W.castRay(ray, 5, true); return h ? +(2.5 - (h.toi ?? h.timeOfImpact)).toFixed(3) : null; };
    const out = {};
    for (const [name, u] of [['walk', -6.9], ['flare', -1.9], ['landing', 0.1]]) {
      const row = []; for (let v = 5.2; v <= 12.4; v += 0.4) row.push(hy(u, v)); out[name + ' u' + u] = row.join(' ');
    }
    return JSON.stringify(out);
  })()`);
  console.log('heights v = 5.2 .. 12.4 step 0.4');
  for (const [k, v] of Object.entries(JSON.parse(heights))) console.log(' ', k, v);
  // walk in: from the lot (v 9.6) toward the door, W held
  await b.eval(`(() => {
    const s = __B.findStore(game, __B.SHOP_LOT);
    const V = game.camera.position.constructor;
    const door = s.heist ? __B.storePoint(s, s.heist.door) : s.toWorld(s.doorX || 0, s.D / 2 - 0.6, new V());
    const P = game.player;
    P.heading = Math.atan2(door.x - P.position.x, door.z - P.position.z);
    game.cameraYaw = P.heading + Math.PI;
    game.cameraPitch = 0.1;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }));
    return true;
  })()`);
  let inside = false;
  for (let i = 0; i < 40; i++) {
    await b.sleep(500);
    const st = JSON.parse(
      await b.eval(`(() => { const s = __B.findStore(game, __B.SHOP_LOT); const p = game.player.position;
      const loc = s.toLocal ? s.toLocal(p.x, p.z) : null;
      return JSON.stringify({ p: [p.x, p.y, p.z].map((v) => +v.toFixed(2)), inside: !!s.isInside?.(p), shown: !!s.built?.visible, loc: loc && [loc.x, loc.z].map((v) => +(+v).toFixed(2)) }); })()`),
    );
    console.log('walk', i, JSON.stringify(st));
    if (st.inside) inside = true;
    if (i === 8 && SHOT) await b.screenshot(SHOT);
    if (inside && i > 2 && st.inside) break;
  }
  await b.eval(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true }))`);
  console.log('ENTERED STORE:', inside);
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 8));
});
