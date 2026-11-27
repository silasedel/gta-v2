#!/usr/bin/env node
// Captured-take review (Nov 21 pm animation round): a row of people on a sidewalk, seen side-on, each playing one
// pose / one-shot (all started together), frames at the given times; or walkers moving along the row with a walk
// style, frames plus a foot-slide measure (planted foot drift, cm per stance).
//   node tools/v2/npcs/anim-nov21.mjs --poses swim_crawl,swim_breast,lie_back_head --times 0.3,1,2 --tag swim
//   node tools/v2/npcs/anim-nov21.mjs --walks walk_limp,walk_drunk,walk_sneak --speed 1.1 --tag walks
//   --front: camera in front instead of side-on; --id p201 (person); --out dir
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
const IDS = String(opt.id || 'p201').split(',');
const TAG = opt.tag || 'r1';
const OUT = opt.out || 'docs/v2/shots/anims_nov21/raw';
// --poses a,b,c;d,e  (groups separated by ';' are filmed one after the other)
const GROUPS = opt.poses
  ? String(opt.poses)
      .split(';')
      .map((g) => g.split(','))
  : [];
const POSES = GROUPS.flat();
const WALKS = opt.walks ? String(opt.walks).split(',') : [];
const TIMES = String(opt.times || '0.3,1,2')
  .split(',')
  .map(Number);
const SP = Number(opt.spacing || 1.5);
fs.mkdirSync(OUT, { recursive: true });
const report = {
  tag: TAG,
  poses: POSES,
  walks: WALKS,
  slide: null,
  errors: [],
};
await withBrowser(
  {
    width: Number(opt.w || 1280),
    height: Number(opt.h || 720),
    maxSeconds: Number(opt.max ?? 600),
  },
  async (b) => {
    await b.goto('http://127.0.0.1:5200/?mute=1' + (opt.q || ''));
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      480,
    );
    await startGame(b);
    await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 11;
    const q = game.city.randomSidewalkPoint?.({ x: 520, y: 0, z: 260 }, 60) || { x: 520, z: 260 };
    game.teleport(q.x, undefined, q.z, 0); return 1; })()`);
    await b.sleep(8000);
    const list = POSES.length ? POSES : WALKS;
    await b.eval(`(async () => {
    const lib = await import((performance.getEntriesByType('resource').find((e) => e.name.includes('/src/npc/people/lib.js')) || { name: '/src/npc/people/lib.js' }).name);
    const ids = ${JSON.stringify(IDS)};
    for (const id of ids) await lib.loadPerson(id);
    const p = game.player.position.clone();
    const e = game.city.roadGraph.nearestEdge(p.x, p.z);
    const list = ${JSON.stringify(list)};
    const n = list.length;
    // the row runs along the street, people facing along it (side-on to the camera on the road side)
    const dx = e.dir.x, dz = e.dir.z;
    let nx = e.point.x - p.x, nz = e.point.z - p.z;
    const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const cx = p.x + dx * 4, cz = p.z + dz * 4;
    const y0 = game.city.groundHeightAt?.(cx, cz, p.y + 1) ?? p.y;
    window.__row = list.map((pose, i) => {
      const off = (i - (n - 1) / 2) * ${SP};
      // walkers: one behind the other along the street; posers: side by side across it
      const x = ${WALKS.length ? 'cx + dx * off * 0 + nx * 0 - nx * off * 0' : 'cx + dx * off'};
      const z = ${WALKS.length ? 'cz' : 'cz + dz * off'};
      const y = game.city.groundHeightAt?.(x, z, y0 + 1) ?? y0;
      const h = game.npc.spawnPosed({ person: ids[i % ids.length], pose: 'idle', pos: { x, y, z }, rot: ${opt.face ? 'Number(' + JSON.stringify(opt.face) + ')' : 'Math.atan2(dx, dz)'}, solid: false });
      return { h, pose, x, y, z };
    });
    window.__cam = { cx, cz, y0, nx, nz, dx, dz };
    const front = ${!!opt.front};
    const dist = ${Number(opt.dist || 0)} || 5.5;
    game.cameraOverride = (dt, cam) => {
      const C = window.__cam;
      const fx = front ? C.dx : C.nx, fz = front ? C.dz : C.nz;
      const tx = C.follow ? C.follow.x : C.cx, tz = C.follow ? C.follow.z : C.cz;
      cam.position.set(tx + fx * dist, C.y0 + ${Number(opt.camy || 1.0)}, tz + fz * dist);
      cam.lookAt(tx, C.y0 + ${Number(opt.looky || 0.8)}, tz);
      cam.fov = 40; cam.updateProjectionMatrix(); return true; };
    return n; })()`);
    await b.sleep(3500);
    if (POSES.length) {
      let base = 0;
      for (const [gi, g] of GROUPS.entries()) {
        await b.eval(`(() => { const C = window.__cam; const n = ${g.length};
          window.__row.forEach((r, i) => {
            const k = i - ${base};
            const on = k >= 0 && k < n;
            r.h.root.visible = on;
            if (!on) { r.h.root.position.y = -500; return; }
            const off = (k - (n - 1) / 2) * ${SP};
            r.h.root.position.set(C.cx + C.dx * off, C.y0, C.cz + C.dz * off);
            r.h.setPose('idle');
          }); return 1; })()`);
        await b.sleep(1500);
        await b.eval(
          `(window.__row.forEach((r, i) => { if (r.h.root.visible) r.h.setPose(r.pose); }), 1)`,
        );
        let last = 0;
        for (const t of TIMES) {
          await b.sleep((t - last) * 1000);
          last = t;
          await b.screenshot(
            `${OUT}/${TAG}_g${gi}_${String(t).replace('.', '')}.jpg`,
            { format: 'jpeg', quality: 82 },
          );
        }
        console.log('[group]', gi, g.join(','));
        base += g.length;
      }
    } else {
      // walkers: each walks the same stretch in turn (one at a time in front of the camera), speed set, root moved
      const sp = opt.speed === 'auto' ? 0 : Number(opt.speed || 1.2);
      report.slide = [];
      for (let i = 0; i < WALKS.length; i++) {
        const res = await b.eval(`(async () => {
        const r = window.__row[${i}];
        window.__row.forEach((o, k) => { o.h.root.visible = k === ${i}; });
        const C = window.__cam;
        r.h.character.setWalk?.(${JSON.stringify(WALKS[i])});
        const own = r.h.character.clips?.[${JSON.stringify(WALKS[i])}]?.userData?.speed;
        const SPD = ${opt.speed === 'auto' ? 'own || 1.2' : sp};
        window.__spd = SPD;
        r.h.speed = SPD;
        const start = { x: C.cx - C.dx * 3, z: C.cz - C.dz * 3 };
        let d = 0;
        const bones = {};
        r.h.root.traverse((o) => { if (o.isBone) { const nm = o.name.replace(/^mixamorig:?/, ''); if (/^(LeftFoot|RightFoot)$/.test(nm)) bones[nm] = o; } });
        const V = game.camera.position.constructor;
        const tr = { LeftFoot: [], RightFoot: [] };
        const t0 = performance.now();
        const step = () => {
          const t = (performance.now() - t0) / 1000;
          d = t * SPD;
          r.h.root.position.set(start.x + C.dx * d, C.y0, start.z + C.dz * d);
          C.follow = { x: r.h.root.position.x, z: r.h.root.position.z };
          for (const k in bones) { const v = bones[k].getWorldPosition(new V()); tr[k].push([t, v.x, v.y, v.z]); }
        };
        game.updaters.push(step);
        await new Promise((res) => setTimeout(res, 5200));
        game.updaters.splice(game.updaters.indexOf(step), 1);
        // planted foot slide: at each sample the lower foot is the planted one; its horizontal world speed
        // (median over the run, cm/s; the body moves at SPD), 0 = no slide
        const out = {};
        const L = tr.LeftFoot.filter((s) => s[0] > 1), R = tr.RightFoot.filter((s) => s[0] > 1);
        const v = [];
        for (let k = 1; k < Math.min(L.length, R.length); k++) {
          const f = L[k][2] < R[k][2] ? L : R;
          if ((L[k][2] < R[k][2]) !== (L[k - 1][2] < R[k - 1][2])) continue;
          const dt = f[k][0] - f[k - 1][0];
          if (dt <= 0) continue;
          v.push(Math.hypot(f[k][1] - f[k - 1][1], f[k][3] - f[k - 1][3]) / dt);
        }
        v.sort((a, b) => a - b);
        out.plantedCmS = v.length ? Math.round(v[Math.floor(v.length / 2)] * 100) : null;
        r.h.speed = 0;
        out.speed = +SPD.toFixed(2);
        out.own = own ? +own.toFixed(2) : null;
        return out;
      })()`);
        report.slide.push({ walk: WALKS[i], cmPerStance: res });
        console.log('[slide]', WALKS[i], JSON.stringify(res));
        // a frame mid-walk
        await b.eval(`(async () => { const r = window.__row[${i}]; const C = window.__cam; const SPD = window.__spd; r.h.speed = SPD;
          const t0 = performance.now(); const st = { x: C.cx - C.dx * 1, z: C.cz - C.dz * 1 };
          window.__wk = () => { const d = (performance.now() - t0) / 1000 * SPD; r.h.root.position.set(st.x + C.dx * d, C.y0, st.z + C.dz * d); C.follow = { x: r.h.root.position.x, z: r.h.root.position.z }; };
          game.updaters.push(window.__wk); return 1; })()`);
        for (const t of TIMES) {
          await b.sleep(t * 1000);
          await b.screenshot(
            `${OUT}/${TAG}_${WALKS[i]}_${String(t).replace('.', '')}.jpg`,
            { format: 'jpeg', quality: 82 },
          );
        }
        await b.eval(
          `(game.updaters.splice(game.updaters.indexOf(window.__wk), 1), window.__row[${i}].h.speed = 0, 1)`,
        );
      }
    }
    report.errors = b.errors.slice(0, 20);
    if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 10));
  },
);
fs.writeFileSync(`${OUT}/${TAG}_report.json`, JSON.stringify(report, null, 1));
console.log('done', TAG);
