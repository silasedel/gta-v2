#!/usr/bin/env node
// In-game check of the Nov 20 security guards (p201-p207): the seven stand in a row on a downtown sidewalk, shot at eye
// level from the front and the back, then walk (staged handles, speed 1.35 m/s moved along the row) front and back,
// plus close-ups of hands / face / belt.
//   node tools/v2/npcs/guards-nov20.mjs [--ids p201,p202] [--tod 11]
// Shots: docs/v2/shots/guards_nov20/game_*.png
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const a = process.argv.slice(2),
  o = {};
for (let i = 0; i < a.length; i++)
  if (a[i].startsWith('--'))
    o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
const IDS = String(o.ids || 'p201,p202,p203,p204,p205,p206,p207').split(',');
const DIR = 'docs/v2/shots/guards_nov20';
fs.mkdirSync(DIR, { recursive: true });
await withBrowser({ width: 1600, height: 900, maxSeconds: 450 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 300);
  if (!(await startGame(b))) console.log('WARN: title did not close');
  await b.eval(`(() => { const t = document.getElementById('title'); if (t) t.style.display = 'none';
    game.timeExternal = true; game.timeOfDay = ${o.tod || 11}; return 1; })()`);
  // a quiet sidewalk downtown
  const at = await b.eval(`(() => { const c = game.city; let q = null;
    for (let r = 40; r <= 400 && !q; r *= 2) for (let k = 0; k < 12 && !q; k++) { const s = c.randomSidewalkPoint?.({ x: 120, y: 0, z: -180 }, r); if (s && Number.isFinite(s.x) && !c.isWater(s.x, s.z)) q = s; }
    q = q || { x: 120, z: -180 }; game.teleport(q.x, undefined, q.z, 0); window.__at = q; return JSON.stringify([q.x | 0, q.z | 0]); })()`);
  console.log('at', at);
  await b.sleep(8000);
  const ok = await b.eval(`(async () => {
    const lib = await import('/src/npc/people/lib.js');
    await Promise.all(${JSON.stringify(IDS)}.map((id) => lib.loadPerson(id)));
    const q = window.__at, P = game.player.position;
    const y = (game.city.groundHeightAt?.(q.x, q.z, P.y + 1) ?? P.y - 0.9);
    // park the player out of frame
    game.teleport(q.x - 30, undefined, q.z - 30, 0);
    window.__g = ${JSON.stringify(IDS)}.map((id, i) => {
      const h = game.npc.spawnPosed({ person: id, place: 'security', pos: { x: q.x + (i - 3) * 1.15, y, z: q.z }, rot: 0, seed: 11 + i });
      return h && { h, id, x0: q.x + (i - 3) * 1.15, z0: q.z, y };
    }).filter(Boolean);
    window.__cam = (px, py, pz, tx, ty, tz) => { game.cameraOverride = (dt, cam) => { cam.position.set(px, py, pz); cam.lookAt(tx, ty, tz); return true; }; };
    return JSON.stringify({ n: window.__g.length, ids: window.__g.map((g) => g.h.id), y });
  })()`);
  console.log('spawned', ok);
  const cam = (dx, dy, dz, tx = 0, ty = 1.0, tz = 0) =>
    b.eval(
      `(() => { const q = window.__at, y = window.__g[0].y; window.__cam(q.x + ${dx}, y + ${dy}, q.z + ${dz}, q.x + ${tx}, y + ${ty}, q.z + ${tz}); return 1; })()`,
    );
  await b.sleep(2500);
  // standing: front (rot 0 = facing +z) and back, eye level 1.65 m
  await cam(0, 1.65, 8.2);
  await b.sleep(1200);
  await b.screenshot(`${DIR}/game_stand_front.png`);
  await cam(0, 1.65, -8.2);
  await b.sleep(1200);
  await b.screenshot(`${DIR}/game_stand_back.png`);
  // close-ups: faces / hands / belts (two people per frame)
  for (let k = 0; k < IDS.length; k += 2) {
    const cx = (k + 0.5 - 3) * 1.15;
    await cam(cx, 1.45, 2.4, cx, 1.15, 0);
    await b.sleep(900);
    await b.screenshot(`${DIR}/game_close_${IDS[k]}.png`);
  }
  // walking toward the camera (+z), 1.35 m/s, moved by an updater
  await b.eval(`(() => { for (const g of window.__g) { g.h.speed = 1.35; g.t = 0; }
    window.__walk = (dt) => { for (const g of window.__g) { g.t += dt; g.h.root.position.z = g.z0 + g.t * 1.35; } };
    game.updaters.push(window.__walk); return 1; })()`);
  await b.sleep(1800);
  await cam(0, 1.65, 9.5, 0, 1.0, 2.5);
  await b.sleep(400);
  await b.screenshot(`${DIR}/game_walk_front.png`);
  // walking away: turn them around
  await b.eval(`(() => { for (const g of window.__g) { g.h.root.rotation.y = Math.PI; g.z0 = g.h.root.position.z; g.t = 0; }
    const w = window.__walk; window.__walk2 = (dt) => { for (const g of window.__g) { g.t += dt; g.h.root.position.z = g.z0 - g.t * 1.35; } };
    game.updaters.splice(game.updaters.indexOf(w), 1, window.__walk2); return 1; })()`);
  await b.sleep(1500);
  await cam(0, 1.65, 7.5, 0, 1.0, 0);
  await b.sleep(400);
  await b.screenshot(`${DIR}/game_walk_back.png`);
  if (b.errors.length)
    console.log('ERRORS', [...new Set(b.errors)].slice(0, 12).join('\n'));
});
