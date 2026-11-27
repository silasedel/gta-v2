#!/usr/bin/env node
// Mari's cell (intro2.prisonCell): how the people on the bunks sit on the bedding. Measures the mattress tops (rays
// straight down along each bunk's middle line) and the bodies' bones (set frame), then films the bunk view, the
// lying close-up and side views of each bunk (looking at the wall, the body seen along its length).
//   node tools/v2/story/bunk-fit.mjs [--out docs/v2/shots/anims_nov21] [--tag fit] [--q '&bunkclip=0']
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++)
  if (a[i].startsWith('--'))
    o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
const OUT = o.out || 'docs/v2/shots/anims_nov21';
const TAG = o.tag || 'fit';
const SHOTS = o.shots ? String(o.shots).split(',') : null;
fs.mkdirSync(OUT, { recursive: true });
// set-frame views: [name, pos, look, mm]
const VIEWS = [
  ['bunk', [1.3, 1.3, 2.6], [4.2, 0.9, 4.6], 24],
  ['bunk_lying', [3.0, 1.2, 2.3], [4.2, 0.7, 3.2], 32],
  // side-on: from the room, square to the wall, level with each bedding
  ['side_lower', [1.2, 0.75, 3.1], [4.6, 0.55, 3.1], 30],
  ['side_upper', [1.2, 1.75, 5.4], [4.6, 1.62, 5.4], 30],
  ['side_sitter', [1.0, 0.9, 5.35], [4.6, 0.6, 5.35], 30],
];
const report = { tag: TAG };
await withBrowser({ width: 1280, height: 720, maxSeconds: 700 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1' + (o.q || ''));
  await b.waitFor(GAME_READY, 480);
  await startGame(b);
  await b.sleep(2500);
  await b.eval('game.story.quitMission(); true');
  await b.eval(`game.story.startMission('intro2.prisonCell').then(() => true)`);
  await b.waitFor('game.story.active && game.story.active.ctx.h.cellmate', 120);
  await b.sleep(6000);
  const m = await b.eval(`(() => {
      const S = { x: -7050, y: 300, z: 1500 };
      const T = game.THREE || game.camera.position.constructor && null;
      const V = game.camera.position.constructor;
      const rc = new (game.THREE?.Raycaster || window.THREE?.Raycaster)();
      const meshes = [];
      const cc = new V(S.x + 2.3, S.y + 1, S.z + 4);
      game.scene.traverse((m) => {
        if (!m.isMesh || m.isSkinnedMesh || !m.visible || !m.geometry) return;
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        const c = m.geometry.boundingSphere.center.clone().applyMatrix4(m.matrixWorld);
        if (c.distanceTo(cc) < 9 && m.geometry.boundingSphere.radius < 12) meshes.push(m);
      });
      const top = (x, z, from) => {
        rc.set(new V(S.x + x, S.y + from, S.z + z), new V(0, -1, 0));
        rc.far = 1.2;
        const h = rc.intersectObjects(meshes, false)[0];
        return h ? +(h.point.y - S.y).toFixed(3) : null;
      };
      const tops = {};
      for (const [k, from] of [['lower', 0.95], ['upper', 2.05]]) {
        tops[k] = [];
        for (let z = 1.9; z <= 6.6; z += 0.1) tops[k].push([+z.toFixed(2), top(4.2, z, from)]);
      }
      const h = game.story.active.ctx.h;
      const bones = {};
      for (const k of ['bunk0', 'bunk1', 'cellmate']) {
        const ac = h[k];
        if (!ac) continue;
        const bb = {};
        ac.root.traverse((x) => {
          if (!x.isBone) return;
          const n = x.name.replace(/^mixamorig:?/, '');
          if (!/^(Hips|Spine|Spine2|Neck|Head|HeadTop_End|LeftShoulder|RightShoulder|LeftLeg|RightLeg|LeftFoot|RightFoot|LeftToeBase|RightToeBase|LeftHand|RightHand|RightForeArm|LeftForeArm)$/.test(n)) return;
          const p = x.getWorldPosition(new V());
          bb[n] = [+(p.x - S.x).toFixed(2), +(p.y - S.y).toFixed(2), +(p.z - S.z).toFixed(2)];
        });
        const r = ac.root.position;
        bones[k] = { root: [+(r.x - S.x).toFixed(2), +(r.y - S.y).toFixed(2), +(r.z - S.z).toFixed(2), +ac.root.rotation.y.toFixed(2)], pose: ac.pose || null, bones: bb };
      }
      return JSON.stringify({ meshes: meshes.length, tops, bones });
    })()`);
  Object.assign(report, JSON.parse(m));
  // over the loop: head center over the pillow top, the hand behind the head and the hips / chest over the mattress
  // top (bunk base + 0.48 / 0.42), sampled every 0.4 s
  const samples = [];
  for (let i = 0; i < 14; i++) {
    samples.push(
      JSON.parse(
        await b.eval(`(() => { const h = game.story.active.ctx.h; const V = game.camera.position.constructor; const o = {};
        for (const [k, base] of [['bunk0', 0], ['bunk1', 1.08]]) { const a = h[k]; if (!a) continue; const r = {};
          a.root.traverse((x) => { const n = x.name.replace(/^mixamorig:?/, ''); if (x.isBone && /^(Head|Hips|RightHand|Spine2)$/.test(n)) r[n] = x.getWorldPosition(new V()).y - 300 - base; });
          o[k] = [+(r.Head - 0.48).toFixed(3), +(r.RightHand - 0.42).toFixed(3), +(r.Hips - 0.42).toFixed(3), +(r.Spine2 - 0.42).toFixed(3)]; }
        return JSON.stringify(o); })()`),
      ),
    );
    await b.sleep(400);
  }
  const stat = (k, j) => {
    const v = samples.map((s) => s[k]?.[j]).filter((x) => x != null);
    return [
      Math.min(...v),
      v.reduce((x, y) => x + y, 0) / v.length,
      Math.max(...v),
    ].map((x) => +x.toFixed(3));
  };
  report.loop = {};
  for (const k of ['bunk0', 'bunk1'])
    report.loop[k] = {
      headOverPillow: stat(k, 0),
      handOverMattress: stat(k, 1),
      hipsOverMattress: stat(k, 2),
      chestOverMattress: stat(k, 3),
    };
  console.log('loop', JSON.stringify(report.loop));
  await b.eval(`(async () => {
    const { getCinema, mmToFov } = await import('/src/ui/menu/cinema.js');
    const cin = getCinema(game);
    cin.begin({ letterbox: false, dof: false, flare: false, grain: 0.6, owner: 'bunkfit' });
    document.body.classList.add('st-cutscene', 'pm-intro');
    game.playerCharacter?.setVisible?.(false);
    window.__cellView = (pos, look, mm) => {
      const S = { x: -7050, y: 300, z: 1500 };
      const W = (v) => [S.x + v[0], S.y + v[1], S.z + v[2]];
      cin.shot({ from: { pos: W(pos), look: W(look) }, dur: 1e6, fov: mmToFov(mm), handheld: 0, aperture: 0 });
      return true;
    };
    return true; })()`);
  for (const [name, pos, look, mm] of VIEWS) {
    if (SHOTS && !SHOTS.includes(name)) continue;
    await b.eval(
      `window.__cellView(${JSON.stringify(pos)}, ${JSON.stringify(look)}, ${mm})`,
    );
    await b.sleep(1500);
    await b.screenshot(path.join(OUT, `${TAG}_${name}.jpg`), {
      format: 'jpeg',
      quality: 85,
    });
  }
  report.errors = [...new Set(b.errors)].slice(0, 20);
  await b.eval('game.story.quitMission(); true');
});
fs.writeFileSync(
  path.join(OUT, `${TAG}_report.json`),
  JSON.stringify(report, null, 1),
);
console.log('done', TAG, 'errors', (report.errors || []).length);
