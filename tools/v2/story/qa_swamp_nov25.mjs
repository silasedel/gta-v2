#!/usr/bin/env node
// Swamp QA (Nov 25): intro2.swamp from its start with both scenes watched to the end.
// - music: the cue of each scene and the scene clock it starts on (2nd Street Shuffle on the sneak and on "Watch me");
// - trees: every drawn trunk within --r m of the camp (bark / wood instanced meshes: the trunk's centroid and radius
//   from its vertices 0.4-1.6 m above its foot) is probed with four level rays from 3 m out toward its middle; the
//   collider's surface against the drawn radius (a ray that hits nothing = a tree you walk through);
// - small plants: Nico walks (W held) a few 30 m lines through the camp's surroundings; frames where his height jumps
//   by more than 12 cm against the last frame while the ground under him does not (a stutter over a plant collider);
// - stills of the camp and of the trees probed.
//   node tools/v2/story/qa_swamp_nov25.mjs --port 5219 [--r 70]
// Report: docs/v2/reports/qa-swamp-nov25.json; stills in docs/v2/shots/showcase_nov25/qa/.
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const o = {};
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) continue;
  const k = args[i].slice(2);
  o[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
}
const PORT = o.port || 5219;
const R = +(o.r || 70);
const SHOTS = path.resolve('docs/v2/shots/showcase_nov25/qa');
const REPORT = path.resolve(
  String(o.out || 'docs/v2/reports/qa-swamp-nov25.json'),
);
fs.mkdirSync(SHOTS, { recursive: true });

const START = `(async () => {
  game.story.quitMission();
  game.story.state.reset();
  for (const id of game.story.intro) {
    if (id === 'intro2.swamp') break;
    await game.story.skipMission(id, { save: false, teleport: false });
  }
  for (let k = 0; k < 120 && !(game.story.active && game.story.active.def.id === 'intro2.swamp'); k++) {
    const cs = game.story.cutscenes.active;
    if (cs) cs.skipped = true;
    if (game.story.active && game.story.active.def.id !== 'intro2.swamp') game.story.quitMission();
    game.story.startMission('intro2.swamp', { from: 'play' });
    await new Promise((r) => setTimeout(r, 500));
  }
  window.__qs = { music: [] };
  game.on('score:cue', (d) => {
    const cs = game.story.cutscenes.active;
    const r = game.story.active;
    window.__qs.music.push({ cue: d.id, cs: cs ? cs.id : null, cst: cs ? +(cs.t || 0).toFixed(2) : null, step: r ? (r.def.steps[r.index] || {}).id : null });
  });
  return 1;
})()`;

const STATE = `JSON.stringify((() => {
  const S = game.story;
  const cs = S.cutscenes.active;
  const r = S.active;
  return { cs: cs ? cs.id : null, cst: cs ? +(cs.t || 0).toFixed(1) : null, m: r ? r.def.id : null, step: r ? (r.def.steps[r.index] || {}).id : null, starting: r ? !!r.starting : null };
})())`;

const TREES = `JSON.stringify((() => {
  const T = window.__T;
  const RAPIER = game.RAPIER;
  const world = game.world;
  const camp = game.story.active.ctx.data.camp;
  const c = camp.spots.fire || camp.spots.yardEdge;
  const out = [];
  const v = new T.Vector3();
  const m4 = new T.Matrix4();
  const wm = new T.Matrix4();
  const isWood = (mesh) => {
    const mats = [].concat(mesh.material || []);
    return /bark|wood|trunk|snag/i.test(mesh.name + ' ' + mats.map((m) => m.name).join(' '));
  };
  const seen = [];
  game.scene.updateMatrixWorld(true);
  game.scene.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry || !isWood(mesh)) return;
    if (/Far|LOD[12]|lod[12]|impostor|shadow/i.test(mesh.name)) return;
    const pos = mesh.geometry.attributes.position;
    if (!pos) return;
    const n = mesh.isInstancedMesh ? mesh.count : 1;
    for (let i = 0; i < n; i++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(i, m4);
        wm.multiplyMatrices(mesh.matrixWorld, m4);
      } else wm.copy(mesh.matrixWorld);
      v.setFromMatrixPosition(wm);
      if (Math.hypot(v.x - c.x, v.z - c.z) > ${R}) continue;
      // the foot: the lowest vertex; the trunk: vertices 0.4-1.6 m above it
      const step = Math.max(1, Math.floor(pos.count / 4000));
      let minY = 1e9;
      const pts = [];
      for (let k = 0; k < pos.count; k += step) {
        const p = new T.Vector3().fromBufferAttribute(pos, k).applyMatrix4(wm);
        pts.push(p);
        if (p.y < minY) minY = p.y;
      }
      const band = pts.filter((p) => p.y > minY + 0.4 && p.y < minY + 1.6);
      if (band.length < 8) continue;
      let cx = 0;
      let cz = 0;
      for (const p of band) { cx += p.x; cz += p.z; }
      cx /= band.length;
      cz /= band.length;
      const ds = band.map((p) => Math.hypot(p.x - cx, p.z - cz)).sort((a, b) => a - b);
      const rad = ds[Math.floor(ds.length * 0.5)];
      if (rad > 1.6 || rad < 0.04) continue;
      if (seen.some((s) => Math.hypot(s[0] - cx, s[1] - cz) < 0.3)) continue;
      seen.push([cx, cz]);
      const y = minY + 1.0;
      const hits = [];
      for (let a = 0; a < 4; a++) {
        const h = (a / 4) * Math.PI * 2 + 0.3;
        const ox = cx + Math.sin(h) * 3;
        const oz = cz + Math.cos(h) * 3;
        const dir = { x: -Math.sin(h), y: 0, z: -Math.cos(h) };
        let t = null;
        try {
          const hit = world.castRay(new RAPIER.Ray({ x: ox, y, z: oz }, dir), 3.2, true, undefined, undefined, game.player.collider || undefined);
          if (hit) t = hit.timeOfImpact ?? hit.toi;
        } catch (e) {}
        hits.push(t == null ? null : +(3 - t).toFixed(2));
      }
      out.push({ mesh: mesh.name.slice(0, 40), x: +cx.toFixed(1), z: +cz.toFixed(1), drawnR: +rad.toFixed(2), colR: hits });
    }
  });
  return out;
})())`;

// walk a straight line with W held and watch the height for stutters
const WALK = (x, z, h) => `(async () => {
  game.teleport(${x}, null, ${z}, ${h});
  await new Promise((r) => setTimeout(r, 1200));
  game.cameraYaw = ${h} + Math.PI;
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }));
  const P = game.player;
  const tr = [];
  const t0 = performance.now();
  await new Promise((done) => {
    const f = () => {
      const p = P.position;
      tr.push([p.x, p.y, p.z, game.city.groundHeightAt(p.x, p.z, p.y + 0.5)]);
      if (performance.now() - t0 < 6000) requestAnimationFrame(f);
      else done();
    };
    requestAnimationFrame(f);
  });
  dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' }));
  const jumps = [];
  for (let i = 1; i < tr.length; i++) {
    const dy = tr[i][1] - tr[i - 1][1];
    const dg = tr[i][3] - tr[i - 1][3];
    if (Math.abs(dy - dg) > 0.12) jumps.push({ i, dy: +dy.toFixed(2), dg: +dg.toFixed(2), x: +tr[i][0].toFixed(1), z: +tr[i][2].toFixed(1) });
  }
  const a = tr[0];
  const b = tr[tr.length - 1];
  return JSON.stringify({ from: [${x}, ${z}], walked: +Math.hypot(b[0] - a[0], b[2] - a[2]).toFixed(1), frames: tr.length, jumps });
})()`;

const report = { when: new Date().toISOString(), states: [], shots: [] };
await withBrowser({ width: 1600, height: 900, maxSeconds: 1500 }, async (b) => {
  const T0 = Date.now();
  const lg = (m) =>
    console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
  const shot = async (name) => {
    const f = path.join(SHOTS, `swamp_${name}.jpg`);
    await b.screenshot(f).catch((e) => lg('shot ' + e));
    report.shots.push(path.relative(process.cwd(), f));
  };
  await b.goto(`http://127.0.0.1:${PORT}/?mute&intro=1` + (o.q || ''));
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(
    `(async () => { window.__T = await import('/node_modules/three/build/three.module.js'); return 1; })()`,
  );
  await b.eval(START);
  lg('swamp started');
  let last = '';
  const seen = new Set();
  for (let k = 0; k < 1400; k++) {
    await b.sleep(500);
    const s = JSON.parse(await b.eval(STATE));
    const key = `${s.step}#${s.cs}`;
    if (key !== last) {
      last = key;
      lg(JSON.stringify(s));
      report.states.push(s);
    }
    if (s.cs) {
      for (const at of [3, 9, 15]) {
        const tag = s.cs + at;
        if (s.cst > at && !seen.has(tag)) {
          seen.add(tag);
          await shot(`${s.cs.replace(/\W/g, '_')}_${at}s`);
        }
      }
      continue;
    }
    if (!s.m || s.starting) continue;
    if (s.step === 'approach' && !seen.has('probe')) {
      seen.add('probe');
      await b.sleep(2000);
      await shot('approach_start');
      const trees = JSON.parse(await b.eval(TREES, 240000));
      report.trees = trees;
      const bad = trees.filter((t) =>
        t.colR.some((x) => x == null || x < t.drawnR - 0.25),
      );
      report.treesBad = bad;
      lg(`trees probed ${trees.length}, walk-through or thin ${bad.length}`);
      // walk lines out from the yard edge in four directions
      const sp = JSON.parse(
        await b.eval(
          `JSON.stringify(game.story.active.ctx.data.camp.spots.yardEdge)`,
        ),
      );
      report.walks = [];
      for (let a = 0; a < 4; a++) {
        const h = (a / 4) * Math.PI * 2;
        const x = sp.x + Math.sin(h) * 6;
        const z = sp.z + Math.cos(h) * 6;
        const w = JSON.parse(await b.eval(WALK(x, z, h), 60000));
        report.walks.push(w);
        lg(
          'walk ' + JSON.stringify({ walked: w.walked, jumps: w.jumps.length }),
        );
        await shot(`walk_${a}`);
      }
      // into the yard: the step's own auto hook
      await b.eval(
        `(() => { const r = game.story.active; r.def.steps[r.index].auto(r.ctx); return 1; })()`,
      );
      continue;
    }
    if (s.step === 'shack' && !seen.has('shack')) {
      seen.add('shack');
      await b.sleep(1500);
      await b.eval(
        `(() => { const r = game.story.active; r.def.steps[r.index].auto(r.ctx); return 1; })()`,
      );
      continue;
    }
    if (s.step === 'escape') {
      await b.sleep(2000);
      await shot('escape_fight');
      break;
    }
  }
  report.music = JSON.parse(await b.eval(`JSON.stringify(window.__qs.music)`));
  report.errors = [...new Set(b.errors)].slice(0, 40);
});
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log(
  JSON.stringify(
    {
      trees: report.trees?.length,
      treesBad: report.treesBad,
      walks: report.walks?.map((w) => ({ walked: w.walked, jumps: w.jumps })),
      music: report.music,
      errors: report.errors.length,
    },
    null,
    1,
  ),
);
