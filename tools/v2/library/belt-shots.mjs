#!/usr/bin/env node
// Nov 21 inbox: the duty-belt baton (src/npc/dutyBelt.js) on two police officers and a metro guard, standing on a quiet
// sidewalk; left-side and three-quarter shots, "after" and "before" (?libswap=0).   node tools/v2/library/belt-shots.mjs after|before
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const MODE = process.argv[2] === 'before' ? 'before' : 'after';
const D = 'docs/v2/shots/inbox_nov21';
const IDS = ['p16', 'p63', 'p205'];
await withBrowser({ width: 1280, height: 800, maxSeconds: 600 }, async (b) => {
  await b.goto(
    'http://127.0.0.1:5200/?mute=1' + (MODE === 'before' ? '&libswap=0' : ''),
  );
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 300);
  await startGame(b);
  await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 11; const c = game.city; let q = null;
    for (let r = 40; r <= 400 && !q; r *= 2) for (let k = 0; k < 12 && !q; k++) { const s = c.randomSidewalkPoint?.({ x: 120, y: 0, z: -180 }, r); if (s && Number.isFinite(s.x) && !c.isWater(s.x, s.z)) q = s; }
    q = q || { x: 120, z: -180 }; game.teleport(q.x, undefined, q.z, 0); window.__at = q; return 1; })()`);
  await b.sleep(8000);
  console.log(
    await b.eval(`(async () => {
    const lib = await import('/src/npc/people/lib.js'), belt = await import('/src/npc/dutyBelt.js');
    await Promise.all(${JSON.stringify(IDS)}.map((id) => lib.loadPerson(id)));
    const q = window.__at, P = game.player.position;
    const y = (game.city.groundHeightAt?.(q.x, q.z, P.y + 1) ?? P.y - 0.9);
    game.teleport(q.x - 30, undefined, q.z - 30, 0);
    window.__y = y;
    const out = [];
    for (const [i, id] of ${JSON.stringify(IDS)}.entries()) {
      const pos = { x: q.x + (i - 1) * 1.6, y, z: q.z };
      let c = null;
      if (id === 'p205') c = game.npc.spawnPosed({ person: id, place: 'security', pos, rot: 0, seed: 11 })?.character;
      else {
        c = game.npc.createCop({ pos, seed: 300 + i * 17 });
        if (c) { game.scene.add(c.root); c.root.position.set(pos.x, pos.y, pos.z); c.root.rotation.y = 0; c.root.visible = true; }
      }
      out.push(c ? [c.npcArch, !!(await belt.addBaton(c))] : 'none');
      if (c && !c.__tick) { c.__tick = 1; game.updaters.push((dt) => c.update?.(dt, { speed: 0, grounded: true })); }
    }
    window.__cam = (px, py, pz, tx, ty, tz) => { game.cameraOverride = (dt, cam) => { cam.position.set(px, py, pz); cam.lookAt(tx, ty, tz); if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); } return true; }; };
    return JSON.stringify(out); })()`),
  );
  await b.sleep(2500);
  // the wearers face +z; their left is +x: one shot from their left-front, one close on the middle officer's hip
  for (const [name, c, t] of [
    ['belt_three', [3.2, 1.4, 3.2], [0, 0.95, 0]],
    ['belt_close', [0.95, 1.1, 0.75], [0.15, 0.95, 0]],
  ]) {
    await b.eval(
      `(() => { const q = window.__at, y = window.__y; window.__cam(q.x + ${c[0]}, y + ${c[1]}, q.z + ${c[2]}, q.x + ${t[0]}, y + ${t[1]}, q.z + ${t[2]}); return 1; })()`,
    );
    await b.sleep(1500);
    await b.screenshot(`${D}/${name}_${MODE}.jpg`);
  }
  console.log(
    'CONSOLE ERRORS',
    [...new Set(b.errors)].length,
    [...new Set(b.errors)].slice(0, 5).join('\n'),
  );
});
