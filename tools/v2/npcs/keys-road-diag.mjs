#!/usr/bin/env node
// Keys town road walking diagnosis (Nov 20): stands at Key Largo spots, runs game.people.walkAudit and prints the
// road samples (tier, mode, edge kind / width / sidewalk flag, lateral offset) and a summary by cause.
//   node tools/v2/npcs/keys-road-diag.mjs [--q "&npc20=0"] [--seconds 20] [--towns 1 | --only towns] [--tag x]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    opt[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
// Key Largo (strip, Nico's street, town), plus the other Keys towns (--towns 1): Marathon (2), Key West (2)
const SPOTS = [
  [-1140, 5536],
  [-1008, 5188],
  [-1084, 5553],
];
const TOWNS = [
  [-2783, 6600],
  [-4895, 5940],
  [-4840, 6040],
  [-2700, 6560],
];
if (opt.towns || opt.only === 'towns') SPOTS.push(...TOWNS);
if (opt.only === 'towns') SPOTS.splice(0, 3);
const OUT_TAG = opt.tag ? '-' + opt.tag : '';
const SECONDS = Number(opt.seconds ?? 20);
const out = {};
await withBrowser(
  { width: 960, height: 540, maxSeconds: Number(opt.max ?? 420) },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1' + (opt.q || ''));
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      480,
    );
    await startGame(b);
    for (const [x, z] of SPOTS) {
      try {
        await measureSpot(b, x, z);
      } catch (e) {
        console.log(x, z, 'FAILED', String(e.message || e).slice(0, 300));
      }
      // written after every spot, so a failure later keeps what was measured
      fs.writeFileSync(
        `docs/v2/reports/keys-road-diag${OUT_TAG}.json`,
        JSON.stringify(out, null, 1),
      );
    }
    if (b.errors.length)
      console.log('ERRORS', [...new Set(b.errors)].slice(0, 10).join('\n'));
  },
);
fs.writeFileSync(
  `docs/v2/reports/keys-road-diag${OUT_TAG}.json`,
  JSON.stringify(out, null, 1),
);

/** teleport to a sidewalk near (x, z), let the street fill, audit the walkers for SECONDS */
async function measureSpot(b, x, z) {
  await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 12;
      // (randomSidewalkPoint falls back to the player spawn in Key Largo when nothing is within the radius: widen it,
      // and keep only a point that really is near the spot)
      const c = game.city; let q = null;
      for (const rad of [40, 120, 300]) {
        const p = c.randomSidewalkPoint?.({ x: ${x}, y: 0, z: ${z} }, rad);
        if (!q && p && Math.hypot(p.x - ${x}, p.z - ${z}) < rad + 30) q = p;
      }
      q = q || { x: ${x}, z: ${z} };
      game.teleport(q.x, undefined, q.z, 0); return 1; })()`);
  await b.sleep(22000);
  await b.eval('(game.people.walkAudit.start(), 1)');
  // also sample the near tier's nav state on the road for 20 s
  await b.eval(`(() => {
      window.__rd = [];
      window.__rdT = setInterval(() => {
        for (const p of game.peds.list) {
          if (!p.active || p.state !== 'walk' || p.dead) continue;
          if (!game.placement?.onRoad?.(p.pos.x, p.pos.z, 0)) continue;
          const n = p.follow ? p.follow.nav : p.nav;
          if (n?.cross) continue;
          const e = n?.edge;
          window.__rd.push({ id: p.id, act: p.act, follow: !!p.follow, nav: !!n, kind: e?.kind, w: e?.width,
            sw: e?.sidewalk, lane: n?.lane && +n.lane.toFixed(2), off: n?.offNow && +n.offNow.toFixed(2),
            path: !!n?.path, dest: !!n?.dest, side: n?.side, aside: p.asideT > 0,
            x: Math.round(p.pos.x), z: Math.round(p.pos.z) });
        }
      }, 500);
      return 1; })()`);
  await b.sleep(SECONDS * 1000);
  const r = JSON.parse(
    await b.eval(
      `JSON.stringify((() => { clearInterval(window.__rdT); const a = game.people.walkAudit.stop(); return { audit: a, near: window.__rd.slice(0, 60), nearN: window.__rd.length }; })())`,
    ),
  );
  r.district = await b.eval(
    'game.city.districtAt?.(game.player.position.x, game.player.position.z)',
  );
  out[x + ',' + z] = r;
  console.log(
    x,
    z,
    r.district,
    'road%',
    r.audit.roadPct,
    'bld%',
    r.audit.bldPct,
    'walkers',
    r.audit.walkersAvg,
    'nearRoadSamples',
    r.nearN,
  );
  const by = {};
  for (const s of r.audit.bad) {
    const k = s.k + ':' + s.tier + ':' + s.mode + ':' + s.kind;
    by[k] = (by[k] || 0) + 1;
  }
  console.log('  audit bad by k:tier:mode:kind', JSON.stringify(by));
  console.log('  near samples', JSON.stringify(r.near.slice(0, 12)));
  console.log('  bad samples', JSON.stringify(r.audit.bad.slice(0, 8)));
}
