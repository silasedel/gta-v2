#!/usr/bin/env node
// Station guard idle set close-ups (Nov 20 overnight, lead): the seven guards p201-p207 in each pose of the set
// (cross_arms, clasp_belt, radio_check), standing in a row on a quiet sidewalk; per pose one front shot of the row at
// eye level and a side close-up of every guard. Shots docs/v2/shots/rig_nov20/guards_<tag>_<pose>_*.jpg, then
// tools/v2/npcs/guard_sheet.py builds the sheets. '--q "&armfit=0"' = before the arm fit.
//   node tools/v2/npcs/guard-poses.mjs --tag after [--q ""] [--poses cross_arms,clasp_belt,radio_check]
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
const TAG = opt.tag || 'run';
const Q = opt.q === true ? '' : opt.q || '';
const POSES = String(opt.poses || 'cross_arms,clasp_belt,radio_check').split(
  ',',
);
const OUT = 'docs/v2/shots/rig_nov20/raw';
fs.mkdirSync(OUT, { recursive: true });
// --ids: any people (the in-game check of re-weighted people uses the same staging)
const IDS = opt.ids
  ? String(opt.ids).split(',')
  : ['p201', 'p202', 'p203', 'p204', 'p205', 'p206', 'p207'];

await withBrowser(
  { width: 1280, height: 720, maxSeconds: Number(opt.max ?? 560) },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1' + Q);
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      480,
    );
    await startGame(b);
    await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 11;
    const q = game.city.randomSidewalkPoint?.({ x: 520, y: 0, z: 260 }, 60) || { x: 520, z: 260 };
    game.teleport(q.x, undefined, q.z, 0); return 1; })()`);
    await b.sleep(9000);
    const ok = await b.eval(`(async () => {
    const lib = await import((performance.getEntriesByType('resource').find((e) => e.name.includes('/src/npc/people/lib.js')) || { name: '/src/npc/people/lib.js' }).name);
    for (const id of ${JSON.stringify(IDS)}) await lib.loadPerson(id);
    // the row stands on this sidewalk along the street, facing the road; the player steps 8 m aside
    const p = game.player.position.clone();
    const e = game.city.roadGraph.nearestEdge(p.x, p.z);
    let nx = p.x - e.point.x, nz = p.z - e.point.z;
    const nl = Math.hypot(nx, nz) || 1;
    nx /= nl;
    nz /= nl;
    window.__gp = { p, h: Math.atan2(-nx, -nz), fx: -nx, fz: -nz, rx: e.dir.x, rz: e.dir.z, list: [] };
    game.teleport(p.x - e.dir.x * 8, undefined, p.z - e.dir.z * 8, 0);
    return 1; })()`);
    console.log('loaded', ok);
    for (const pose of POSES) {
      await b.eval(`(() => {
      const G = window.__gp;
      for (const hd of G.list) hd.remove?.();
      G.list = [];
      ${JSON.stringify(IDS)}.forEach((id, k) => {
        const s = (k - ${(IDS.length - 1) / 2}) * 2.4; // wide apart: the side close-ups look along the row
        const x = G.p.x + G.rx * s, z = G.p.z + G.rz * s;
        const y = game.city.groundHeightAt?.(x, z, G.p.y + 1) ?? G.p.y;
        const hd = game.npc.spawnPosed({ person: id, pose: '${pose}', pos: { x, y, z }, rot: G.h, seed: 17 + k });
        if (hd) { hd.x = x; hd.y = y; hd.z = z; G.list.push(hd); }
      });
      game.player.visible = false;
      return G.list.length; })()`);
      await b.sleep(3500);
      // front of the row, eye level
      await b.eval(`(() => { const G = window.__gp; const cy = G.p.y + 1.6;
      game.cameraOverride = (dt, cam) => { cam.position.set(G.p.x + G.fx * 9, cy, G.p.z + G.fz * 9);
        cam.lookAt(G.p.x, cy - 0.35, G.p.z); cam.fov = 75; cam.updateProjectionMatrix(); return true; }; return 1; })()`);
      await b.sleep(2000);
      await b.screenshot(`${OUT}/guards_${TAG}_${pose}_row.jpg`, {
        format: 'jpeg',
        quality: 85,
      });
      for (let k = 0; k < IDS.length; k++) {
        for (const view of ['front', 'side']) {
          await b
            .eval(
              `(() => { const G = window.__gp; const hd = G.list[${k}]; if (!hd) return 0;
          // the guard faces f (the road): front camera on that side, side camera along the row
          const d = '${view}' === 'front' ? [G.fx, G.fz] : [G.rx, G.rz];
          const hp = hd.root.position;
          const cx = hp.x + d[0] * 1.55, cz = hp.z + d[1] * 1.55, cy = hp.y + 1.25;
          game.cameraOverride = (dt, cam) => { cam.position.set(cx, cy, cz); cam.lookAt(hp.x, hp.y + 1.12, hp.z);
            cam.fov = 40; cam.updateProjectionMatrix(); return true; };
          return JSON.stringify({ id: hd.character?.personMeta?.id, hx: +hd.root.position.x.toFixed(1), hz: +hd.root.position.z.toFixed(1), cx: +cx.toFixed(1), cz: +cz.toFixed(1) }); })()`,
            )
            .then((r) => k === 0 && console.log('  cam', r));
          await b.sleep(700);
          await b.screenshot(
            `${OUT}/guards_${TAG}_${pose}_${IDS[k]}_${view}.jpg`,
            {
              format: 'jpeg',
              quality: 82,
            },
          );
        }
      }
      console.log('pose', pose, 'done');
    }
    await b.eval(
      `(() => { game.cameraOverride = null; game.player.visible = true; return 1; })()`,
    );
    const errs = [...new Set(b.errors)];
    console.log('console errors', errs.length);
    if (errs.length) console.log(errs.slice(0, 10).join('\n'));
  },
);
