#!/usr/bin/env node
// Awake dynamic bodies (Nov 20): what keeps Rapier busy near Nico's house (steps of 30-45 ms with ~60-80 awake bodies).
// Each awake dynamic body is matched to a vehicle (car / boat, AI / parked), a dynamic prop or nothing, with its distance.
//   node tools/v2/perf/awake_nov20.mjs [--at -1008,5174] [--wait 30]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    o[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const [X, Z] = String(o.at || '-1008,5174')
  .split(',')
  .map(Number);

const CENSUS = `(() => {
  const w = game.world, p = game.player.position;
  const veh = new Map();
  for (const v of game.vehicles?.list || []) if (v.body) veh.set(v.body.handle, (v.isBoat ? 'boat' : v.isAircraft ? 'air' : 'car') + (v.ai ? '-ai' : '') + (v.parked ? '-parked' : '') + (v.frozen ? '-frozen' : ''));
  for (const b of game.boats?.list || []) if (b.body && !veh.has(b.body.handle)) veh.set(b.body.handle, 'boat2');
  const by = {};
  const far = [];
  w.bodies.forEach((b) => {
    if (!b.isDynamic() || b.isSleeping()) return;
    const t = b.translation(), v = b.linvel();
    const d = Math.hypot(t.x - p.x, t.z - p.z);
    let k = veh.get(b.handle);
    if (!k) { const near = game.dynProps?.near?.(t.x, t.z, 2) || []; k = near.some((r) => r.body === b) ? 'dynProp' : 'other'; }
    const key = k + (d > 120 ? ' far' : ' near');
    by[key] = (by[key] || 0) + 1;
    if (k === 'other' && far.length < 12) far.push([Math.round(t.x), +t.y.toFixed(1), Math.round(t.z), Math.round(d), +Math.hypot(v.x, v.y, v.z).toFixed(2), b.numColliders(), b.numColliders() ? b.collider(0).shapeType() : null, +b.mass().toFixed(1)]);
  });
  return JSON.stringify({ by, other: far, stepMax: game.sceneQueryGuard?.stepMax });
})()`;

await withBrowser({ width: 1280, height: 720, maxSeconds: 600 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute' + (o.q || ''));
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 600);
  await startGame(b);
  // --from x,z: start there first (bodies left behind by a teleport are the interesting ones)
  if (o.from) {
    const [fx, fz] = String(o.from).split(',').map(Number);
    await b.eval(`(game.teleport(${fx}, undefined, ${fz}), 1)`);
    await b.sleep(30000);
  }
  await b.eval(`(game.teleport(${X}, undefined, ${Z}), 1)`);
  await b.sleep(+(o.wait || 30) * 1000);
  const r = await b.eval(CENSUS);
  console.log(typeof r === 'string' ? r : JSON.stringify(r));
});
