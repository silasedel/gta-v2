#!/usr/bin/env node
// Daily schedules (Nov 20, round 3): the same spots at several hours. Per spot and hour: the schedule density
// (game.people.densityFor), live near / crowd people, what the crowd is out doing (w.act), and a screenshot into
// docs/v2/shots/npcs_nov20/r3_sched_<spot>_<hour>.jpg.
//   node tools/v2/npcs/schedule-shots.mjs [--q "&sched=0"] [--tag r3] [--hours 8,13,18,23]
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
const TAG = opt.tag || 'r3';
const HOURS = String(opt.hours || '8,13,18,23')
  .split(',')
  .map(Number);
const OUT = 'docs/v2/shots/npcs_nov20';
fs.mkdirSync(OUT, { recursive: true });
const SPOTS = [
  { name: 'beach', x: 2440, z: 600, sand: true },
  { name: 'downtown', x: 407, z: -110 },
];
const res = { tag: TAG, q: opt.q || '', rows: [] };
await withBrowser(
  { width: 1100, height: 620, maxSeconds: Number(opt.max ?? 560) },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1' + (opt.q || ''));
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      480,
    );
    await startGame(b);
    for (const s of SPOTS) {
      await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = ${HOURS[0]};
      const c = game.city;
      let q = ${!!s.sand} ? game.peds._nav?.sandPoint?.({ x: ${s.x}, y: 0, z: ${s.z} }, 120) : null;
      q = q || c.randomSidewalkPoint?.({ x: ${s.x}, y: 0, z: ${s.z} }, 40) || { x: ${s.x}, z: ${s.z} };
      game.teleport(q.x, undefined, q.z, 0); return 1; })()`);
      await b.sleep(8000);
      for (const h of HOURS) {
        await b.eval(`(game.timeOfDay = ${h}, 1)`);
        await b.sleep(22000);
        const r = JSON.parse(
          await b.eval(`JSON.stringify((() => {
          const p = game.player.position;
          const acts = {};
          for (const w of game.people.crowd.list) {
            if (w.gone || w.leaving) continue;
            const k = w.lounger ? 'lounger' : w.act || (w.still ? 'still' : 'walk');
            acts[k] = (acts[k] || 0) + 1;
          }
          return { zone: game.city.zoneAt(p.x, p.z), district: game.city.districtAt?.(p.x, p.z),
            density: +(game.people.densityFor(p.x, p.z) || 0).toFixed(2),
            near: game.peds.list.filter((q) => q.active).length, crowd: game.people.crowd.count, acts };
        })())`),
        );
        r.spot = s.name;
        r.hour = h;
        res.rows.push(r);
        console.log(JSON.stringify(r));
        await b.screenshot(
          `${OUT}/${TAG}_sched_${s.name}_${String(h).padStart(2, '0')}.jpg`,
          {
            format: 'jpeg',
            quality: 78,
          },
        );
      }
    }
    if (b.errors.length)
      console.log('ERRORS', [...new Set(b.errors)].slice(0, 10).join('\n'));
  },
);
fs.writeFileSync(
  `docs/v2/reports/npcs-nov20-sched-${TAG}.json`,
  JSON.stringify(res, null, 1),
);
