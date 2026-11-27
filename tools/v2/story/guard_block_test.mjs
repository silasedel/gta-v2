#!/usr/bin/env node
// Solid staged people (src/npc/arch/stagedBody.js): starts intro2.prisonWalk, then runs Mari straight at the hallway
// guard from 8 directions, walking and sprinting, and at a standing inmate, and reports the closest she got (center to
// center; the two capsules touch at ~0.55 m). A walk-through shows as a distance near 0 or her ending up past him.
//   node tools/v2/story/guard_block_test.mjs [--tag after] [--q "&solidnpc=0"] [--out docs/v2/shots/interiors_nov21]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--'))
    o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
}
const OUT = o.out || 'docs/v2/shots/interiors_nov21';
const TAG = o.tag || 'after';
fs.mkdirSync(OUT, { recursive: true });

// page side: one run at the person `name` from angle `ang` (rad, around him), `d` m out, sprinting or walking
const RUN = (name, ang, sprint, d = 2.2) => `(async () => {
  const ctx = game.story.active && game.story.active.ctx;
  const h = ctx && ctx.h[${JSON.stringify(name)}];
  if (!h) return JSON.stringify({ err: 'no ' + ${JSON.stringify(name)} });
  const r = h.root.position;
  const P = game.player;
  // the runway: out from the person along the angle until a wall (static colliders only), 0.45 m short of it, and only
  // over floor. A start behind the set's wall (the inmate leans on the corridor wall) is no test: it was measured as a
  // walk-through when Mari, put down past the wall with no floor under her, fell away under the person.
  const R = game.RAPIER, W = game.world, QF = R.QueryFilterFlags;
  const STATIC = QF.EXCLUDE_KINEMATIC | QF.EXCLUDE_DYNAMIC | QF.EXCLUDE_SENSORS;
  const dir = { x: Math.sin(${ang}), y: 0, z: Math.cos(${ang}) };
  const wall = W.castRay(new R.Ray({ x: r.x, y: r.y + 1.0, z: r.z }, dir), ${d} + 0.45, true, STATIC);
  const run = wall ? Math.min(${d}, wall.timeOfImpact - 0.45) : ${d};
  if (run < 0.9) return JSON.stringify({ skip: 'wall', wallAt: +(wall.timeOfImpact).toFixed(2) });
  const sx = r.x + dir.x * run, sz = r.z + dir.z * run;
  const floor = W.castRay(new R.Ray({ x: sx, y: r.y + 1.0, z: sz }, { x: 0, y: -1, z: 0 }), 1.6, true, STATIC);
  if (!floor) return JSON.stringify({ skip: 'no floor' });
  game.teleport(sx, r.y, sz, Math.atan2(r.x - sx, r.z - sz));
  await new Promise((q) => setTimeout(q, 900));
  const key = (c, dn) => window.dispatchEvent(new KeyboardEvent(dn ? 'keydown' : 'keyup', { code: c, key: c, bubbles: true }));
  key('KeyW', true);
  if (${sprint}) key('ShiftLeft', true);
  let min = 1e9, fell = false, t0 = performance.now();
  while (performance.now() - t0 < 1800) {
    const dx = r.x - P.position.x, dz = r.z - P.position.z;
    game.cameraYaw = Math.atan2(dx, dz) + Math.PI; // keep running at him
    // a fall under the person would read as 0 m horizontally: count only while she is on his floor
    if (Math.abs(P.position.y - r.y) < 0.6) min = Math.min(min, Math.hypot(dx, dz));
    else fell = true;
    await new Promise((q) => setTimeout(q, 16));
  }
  key('KeyW', false);
  key('ShiftLeft', false);
  // past him = she ended up on his far side along her run
  const ux = -Math.sin(${ang}), uz = -Math.cos(${ang});
  const past = (P.position.x - r.x) * ux + (P.position.z - r.z) * uz;
  return JSON.stringify({ run: +run.toFixed(2), min: +min.toFixed(3), past: +past.toFixed(2), fell, solid: !!h.solid });
})()`;

const results = [];
await withBrowser({ width: 1280, height: 720, maxSeconds: 600 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute' + (o.q || ''));
  await startGame(b);
  await b.eval(`(game.story.startMission('intro2.prisonWalk'), true)`);
  await b.waitFor(
    'game.story.active && game.story.active.ctx && game.story.active.ctx.h.guard && !game.story.cutscenes?.active',
    180,
  );
  await b.sleep(3000);
  // hold the guard still for the runs (the walker would walk him off down the corridor)
  await b.eval(
    `(() => { const c = game.story.active.ctx; c.data.walk.update = () => { c.h.guard.speed = 0; }; return true; })()`,
  );
  const inmate = await b.eval(
    `(() => { const c = game.story.active.ctx; const k = Object.keys(c.h).find((n) => n.startsWith('inmate_') && c.h[n].solid); return k || ''; })()`,
  );
  const targets = [['guard', 8]];
  if (inmate) targets.push([inmate, 8]);
  for (const [name, n] of targets) {
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      for (const sprint of [false, true]) {
        const r = JSON.parse(await b.eval(RUN(name, ang, sprint)));
        r.name = name;
        r.ang = Math.round((ang * 180) / Math.PI);
        r.sprint = sprint;
        results.push(r);
        console.log(JSON.stringify(r));
        if (name === 'guard' && i === 2 && sprint)
          await b.screenshot(path.join(OUT, `guard_${TAG}_run_into.png`));
      }
    }
  }
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 6));
});
const through = results.filter((r) => !r.skip && (r.fell || r.min < 0.4 || r.past > 0.3));
const skipped = results.filter((r) => r.skip);
console.log(`skipped (no runway: wall or no floor) ${skipped.length}`);
console.log(`runs ${results.length}, walked through ${through.length}`);
fs.writeFileSync(
  path.join(OUT, `guard_block_${TAG}.json`),
  JSON.stringify({ results, through: through.length, skipped: skipped.length }, null, 1),
);
