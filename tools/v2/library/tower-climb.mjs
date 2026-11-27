#!/usr/bin/env node
// Nov 21: walk the Everglades tower's stairs (src/world/everglades/tower.js climb()) with a character controller set up
// like the player's (capsule, 0.35 m autostep, 50 degree climb), from the ground to the lookout and back down, and shoot
// the stair, the lookout and the view.   node tools/v2/library/tower-climb.mjs
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const D = 'docs/v2/shots/inbox_nov21';
await withBrowser({ width: 1280, height: 800, maxSeconds: 1200 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1');
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 480);
  await startGame(b);
  await b.eval(
    `(() => { game.timeExternal = true; game.timeOfDay = 16; game.weather?.set?.('clear', { instant: true }); game.teleport(-1590, undefined, -770, 0); return 1; })()`,
  );
  await b.sleep(15000);
  const sp = JSON.parse(
    await b.eval(`JSON.stringify(game.everglades.parts.tower.spot)`),
  );
  await b.eval(
    `game.teleport(${sp.x - Math.sin(sp.heading) * 14}, undefined, ${sp.z - Math.cos(sp.heading) * 14}, ${sp.heading})`,
  );
  let top = 0;
  for (let k = 0; k < 14 && !top; k++) {
    await b.sleep(5000);
    top = Number(await b.eval(`game.everglades.parts.tower.spot.top || 0`));
  }
  console.log(
    'spot',
    JSON.stringify(sp),
    'top',
    top,
    'climb',
    await b.eval(`JSON.stringify(game.everglades.parts.tower.stats.climb)`),
  );
  // simulate: a capsule walker along the switchback, waypoints in the tower frame
  const res = await b.eval(`(() => {
    const R = game.RAPIER, W = game.world, sp = game.everglades.parts.tower.spot, hd = sp.heading, c = Math.cos(hd), s = Math.sin(hd);
    const y0 = sp.top - 11.6, F = 7, LX = 0.75;
    const wx = (lx, lz) => [sp.x + lx * c + lz * s, sp.z - lx * s + lz * c];
    const pts = [[-LX, -2.6]];
    for (let k = 0; k < F; k++) { const up = k % 2 === 0, cx = up ? -LX : LX; pts.push([cx, up ? 1.0 : -1.0]); if (k < F - 1) { pts.push([cx, up ? 1.25 : -1.25]); pts.push([-cx, up ? 1.25 : -1.25]); } }
    pts.push([-LX, 2.0], [0, 2.6]); // onto the deck, to the water side rail
    const kcc = W.createCharacterController(0.02); kcc.setUp({ x: 0, y: 1, z: 0 }); kcc.enableAutostep(0.35, 0.2, false); kcc.enableSnapToGround(0.35); kcc.setMaxSlopeClimbAngle(50 * Math.PI / 180); kcc.setMinSlopeSlideAngle(40 * Math.PI / 180);
    const [sx, sz] = wx(pts[0][0], pts[0][1]);
    const body = W.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(sx, y0 + 1.2, sz));
    const col = W.createCollider(R.ColliderDesc.capsule(0.62, 0.28), body);
    const log = []; let stuck = 0, vy = 0;
    const walk = (list) => { for (let i = 1; i < list.length; i++) { const [tx, tz] = wx(list[i][0], list[i][1]); for (let n = 0; n < 400; n++) { const p = body.translation(); const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); if (d < 0.08) break; vy = Math.max(vy - 0.012, -0.4); const step = Math.min(0.06, d); kcc.computeColliderMovement(col, { x: dx / d * step, y: vy, z: dz / d * step }); if (kcc.computedGrounded()) vy = -0.02; const m = kcc.computedMovement(); body.setNextKinematicTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z }); W.step(); if (n === 399) stuck++; } const p = body.translation(); log.push(+(p.y - y0 - 0.9).toFixed(2)); } };
    walk(pts);
    const up = { feet: log.slice(), stuck };
    const back = pts.slice().reverse(); log.length = 0; stuck = 0; walk(back);
    const down = { feet: log.slice(), stuck };
    W.removeRigidBody(body);
    return JSON.stringify({ up, down });
  })()`);
  console.log('climb', res);
  fs.writeFileSync(`${D}/tower_climb.json`, res);
  // shots: the foot of the stair, standing on the lookout, the view out over the water
  const shot = async (name, cam, look) => {
    await b.eval(`(() => { const sp = game.everglades.parts.tower.spot, hd = sp.heading, c = Math.cos(hd), s = Math.sin(hd), y0 = sp.top - 11.6;
      const w = (l) => [sp.x + l[0] * c + l[2] * s, y0 + l[1], sp.z - l[0] * s + l[2] * c];
      const C = w(${JSON.stringify(cam)}), L = w(${JSON.stringify(look)});
      game.cameraOverride = (dt, cam) => { cam.position.set(...C); cam.lookAt(...L); if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } return true; }; return 1; })()`);
    await b.sleep(2500);
    await b.screenshot(`${D}/${name}.jpg`);
  };
  await shot('tower_climb_stairs', [-4.5, 2.2, -5.5], [-0.5, 2.5, 0]);
  // put the player on the lookout and shoot from behind them toward the water
  await b.eval(
    `(() => { const sp = game.everglades.parts.tower.spot, hd = sp.heading; game.teleport(sp.x + Math.sin(hd) * 2.2, sp.top + 0.1, sp.z + Math.cos(hd) * 2.2, hd); return 1; })()`,
  );
  await b.sleep(4000);
  console.log(
    'player on deck y-top',
    await b.eval(
      `(game.player.position.y - game.everglades.parts.tower.spot.top).toFixed(2)`,
    ),
  );
  await shot('tower_climb_lookout', [0.8, 13.5, -2.2], [0, 12.2, 2.6]);
  await shot('tower_climb_view', [0, 13.4, 2.0], [0, 10.5, 40]);
  console.log(
    'CONSOLE ERRORS',
    [...new Set(b.errors)].length,
    [...new Set(b.errors)].slice(0, 5).join('\n'),
  );
});
