#!/usr/bin/env node
// QA Nov 22: why the player stops at a store's street door. Walks in from 3 m out and lists the colliders the player's
// path runs into (ray from the chest toward the room).   PORT=5263 node tools/v2/interiors/qa_doorprobe.mjs --id 882
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const ID = Number(args[args.indexOf('--id') + 1] || 882);
const FROM = args.includes('--from')
  ? Number(args[args.indexOf('--from') + 1])
  : 3;
const PORT = process.env.PORT || '5263';
await withBrowser({ width: 1280, height: 720, maxSeconds: 200 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute=1`);
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 150);
  await startGame(b);
  // warm-up: the first key press after the start can be eaten (the first store of a run never got walked into)
  await b.sleep(3000);
  await b.key('KeyW', true);
  await b.sleep(1200);
  await b.key('KeyW', false);
  const warm = await b.eval(
    'JSON.stringify([game.player.position.x.toFixed(2), game.player.position.z.toFixed(2), !!game.ui?.paused, document.pointerLockElement ? 1 : 0])',
  );
  console.log('warm-up', warm);
  await b.eval(`(() => { const s = game.interiorsV2.list.find((x) => x.sf?.id === ${ID}); window.__st = s;
    const w = s.toWorld(s.doorX ?? 0, s.D / 2 + ${FROM}, new game.camera.position.constructor());
    game.teleport(w.x, undefined, w.z, s.facing + Math.PI); game.cameraYaw = s.facing; return 1; })()`);
  for (let k = 0; k < 20; k++) {
    await b.sleep(1000);
    if (await b.eval('!!(__st.built?.ready && __st.built?.visible)')) break;
  }
  await b.sleep(1000);
  await b.key('KeyW', true);
  for (let k = 0; k < 10; k++) {
    await b.sleep(400);
    console.log(
      'trace',
      await b.eval(
        `(() => { const p = game.player.position, l = __st.toLocal(p.x, p.z, {}); return JSON.stringify([+l.z.toFixed(2), +p.y.toFixed(2), +game.city.groundHeightAt(p.x, p.z).toFixed(2)]); })()`,
      ),
    );
  }
  await b.key('KeyW', false);
  await b.sleep(500);
  const r =
    await b.eval(`(() => { const s = __st, p = game.player.position, R = game.RAPIER, W = game.world;
    const inv = s.toLocal(p.x, p.z, {});
    const dir = { x: -Math.sin(s.facing), y: 0, z: -Math.cos(s.facing) };
    const hits = [];
    for (const y of [0.05, 0.2, 0.45, 0.9, 1.5]) {
      const h = W.castRay(new R.Ray({ x: p.x + dir.x * 0.45, y: p.y + y, z: p.z + dir.z * 0.45 }, dir), 3, true, undefined, undefined, undefined, game.player.collider || undefined);
      if (h) { const c = h.collider; const pb = c.parent(); hits.push({ y, toi: +h.timeOfImpact?.toFixed?.(2) ?? h.toi, shape: c.shape?.type, he: c.halfExtents?.(), t: c.translation(), rot: c.rotation(), body: pb ? pb.bodyType() : null, h: c.handle }); }
    }
    return JSON.stringify({ pos: [p.x.toFixed(2), p.y.toFixed(2), p.z.toFixed(2)], local: inv && [inv.x.toFixed(2), inv.z.toFixed(2)], D: s.D, doorX: s.doorX, cur: game.interiorsV2.current?.sf?.id ?? null, hits }); })()`);
  console.log(r);
  await b.screenshot(
    'docs/v2/shots/qa_nov22/stores/probe_door_' + ID + '.jpg',
    { format: 'jpeg', quality: 70 },
  );
  console.log('errors', b.errors.length, b.errors.slice(0, 3));
});
