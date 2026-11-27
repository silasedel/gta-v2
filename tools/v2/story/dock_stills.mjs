#!/usr/bin/env node
// intro2.switchNico dock cutscene: one still per shot plus a cast probe (pose, LOD, light) for look development.
//   node tools/v2/story/dock_stills.mjs [--port 5213] [--tag before] [--out docs/v2/shots/showcase_nov25/dock]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (!a[i].startsWith('--')) continue;
  const k = a[i].slice(2);
  o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
}
const OUT = o.out || 'docs/v2/shots/showcase_nov25/dock';
const TAG = o.tag || 'still';
const PORT = o.port || 5213;
const SHOTS = (o.shots || '0,1,2,3,4').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });

// what each cutscene actor is doing: pose, mesh detail, clip state
const PROBE = `(() => {
  const cs = game.story.cutscenes.active;
  if (!cs) return 'no cutscene';
  const out = {};
  for (const [k, h] of Object.entries(cs.actors || {})) {
    const c = h.character;
    const cam = game.camera.position;
    out[k] = {
      lod: c.lodLevel,
      dist: +h.root.position.distanceTo(cam).toFixed(2),
      pose: c.pose || c.state?.pose || null,
      mixer: !!c.mixer,
      actions: c.mixer ? c.mixer._actions.filter((x) => x.isRunning()).map((x) => x._clip.name) : null,
    };
  }
  out.hour = game.timeOfDay;
  return JSON.stringify(out);
})()`;

// every person-like mesh within 45 m of the camera: who, which mesh, visible
const PEOPLE = `(() => {
  const cam = game.camera.position;
  const out = [];
  const v = new (game.camera.position.constructor)();
  game.scene.traverse((m) => {
    if (!(m.isSkinnedMesh || m.isInstancedMesh) || !m.visible) return;
    m.getWorldPosition(v);
    if (v.distanceTo(cam) > 45) return;
    let r = m;
    while (r.parent && r.parent !== game.scene) r = r.parent;
    const ped = (game.peds?.list || []).find((q) => q.root === r);
    const pedInfo = ped
      ? 'PED active=' + ped.active + ' state=' + (ped.state || ped.mode || '') + ' keys=' + Object.keys(ped).slice(0, 25).join(',')
      : 'staged=' + !!r.userData?.staged;
    out.push([r.name, pedInfo, m.name, m.isInstancedMesh ? m.count : '', v.toArray().map((x) => +x.toFixed(1))].join(' '));
  });
  return out.slice(0, 40).join('\\n');
})()`;

// what is under a few screen points of the top still (pixel coordinates of an 800 x 450 copy)
const RAY = `(async () => {
  const T = await import('/node_modules/.vite/deps/three.js');
  const pts = [[360, 90], [600, 250], [300, 330], [215, 105], [250, 200], [430, 380]];
  const out = [];
  const rc = new T.Raycaster();
  for (const [px, py] of pts) {
    const ndc = new T.Vector2((px / 800) * 2 - 1, -((py / 450) * 2 - 1));
    rc.setFromCamera(ndc, game.camera);
    let hits = [];
    try {
      hits = rc.intersectObjects(game.scene.children, true);
    } catch (e) {
      hits = [];
    }
    const bed = hits.find((h) => h.object.name === 'seabed');
    if (bed) {
      const { x, z } = bed.point;
      const c = game.city;
      const D = game.miamiData;
      out.push(
        '  bed@' + x.toFixed(1) + ',' + z.toFixed(1) +
        ' water=' + c.isWater(x, z) +
        ' surf=' + D?.surfaceAt?.(x, z) +
        ' pier=' + D?.isPierAt?.(x, z) +
        ' terr=' + c.terrain?.heightAt?.(x, z)?.toFixed?.(2) +
        ' gh=' + c.groundHeightAt(x, z).toFixed(2) +
        ' zone=' + c.zoneAt?.(x, z),
      );
    }
    hits = hits.filter((h) => h.object.visible && !h.object.isSkinnedMesh).slice(0, 4);
    out.push(px + ',' + py + ': ' + hits.map((h) => {
      const m = h.object;
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      let r = m;
      while (r.parent && r.parent !== game.scene) r = r.parent;
      return r.name + '/' + (m.name || m.type) + '[' + (mat?.name || mat?.type) + ' tr=' + mat?.transparent + '] y=' + h.point.y.toFixed(2);
    }).join(' | '));
  }
  return out.join('\\n');
})()`;

// top-level objects with a mesh within 7 m of the middle of the pier (frame [0, -9]): what stands in the set
const NEAR = `(() => {
  const m = game.story.active.ctx.data.marina.spots.meet;
  const fx = Math.sin(m.heading);
  const fz = Math.cos(m.heading);
  const cx = m.x - 17 * fx;
  const cz = m.z - 17 * fz;
  const V = game.camera.position.constructor;
  const v = new V();
  const seen = new Map();
  game.scene.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    o.getWorldPosition(v);
    if (Math.hypot(v.x - cx, v.z - cz) > 9) return;
    let r = o;
    while (r.parent && r.parent !== game.scene) r = r.parent;
    const key = r.name + '/' + (o.isInstancedMesh ? 'inst' + o.count : o.name);
    seen.set(key, v.toArray().map((x) => +x.toFixed(1)).join(','));
  });
  return [...seen].slice(0, 40).map((e) => e.join(' ')).join('\\n');
})()`;

// [name, pos, look, mm] in the meeting frame (right, up, forward)
const SET_STILLS = [
  ['shore', [3, 3.2, -40], [0, 0.5, 0], 26],
  ['sea', [-6, 2.5, 22], [0, 0.8, -20], 24],
  ['top', [14, 26, -20], [0, 0, -14], 24],
];

await withBrowser(
  { width: 1280, height: 720, maxSeconds: +(o.max || 900) },
  async (b) => {
    await b.goto(`http://localhost:${PORT}/?mute`);
    await b.waitFor(GAME_READY, 480);
    await startGame(b);
    await b.eval('game.story.quitMission(); game.cutsceneSlow = 8; true');
    await b.eval(
      "game.story.startMission('intro2.switchNico').then(() => true)",
    );
    await b.waitFor('game.story.cutscenes.active', 240);
    for (const k of SHOTS) {
      await b.waitFor(`(game.story.cutscenes.active?.shot ?? -1) >= ${k}`, 400);
      await b.sleep(k === 0 ? 12000 : 6000);
      const f = path.join(OUT, `${TAG}_shot${k}.png`);
      await b.screenshot(f);
      console.log('[dock]', f, await b.eval(PROBE));
    }
    console.log('[people]', await b.eval(PEOPLE));
    console.log('[near]', await b.eval(NEAR));
    if (o.extra) console.log('[extra]', await b.eval(o.extra));
    await b.eval(
      'game.cutsceneSlow = 1; game.story.cutscenes.active && (game.story.cutscenes.active.skipped = true); true',
    );
    await b.waitFor('!game.story.cutscenes.active', 60);
    await b.sleep(1500);
    // fixed stills of the set: from the shore end down the pier, and from the water back at the shore
    for (const [name, pos, look, mm] of SET_STILLS) {
      const def = {
        id: 'dock-still',
        skippable: false,
        fadeIn: false,
        fadeOut: false,
        frame: '__FRAME__',
        shots: [{ dur: 30, mm, from: { pos, look }, handheld: 0 }],
      };
      await b.eval(`(() => {
        const d = ${JSON.stringify(def)};
        d.frame = game.story.active.ctx.data.marina.spots.meet;
        game.story.playCutscene(d);
        return true;
      })()`);
      await b.sleep(5000);
      const f = path.join(OUT, `${TAG}_set_${name}.png`);
      await b.screenshot(f);
      console.log('[dock]', f);
      if (o.ray && name === 'top') console.log('[ray]', await b.eval(RAY));
      await b.eval(
        'game.story.cutscenes.active && (game.story.cutscenes.active.skipped = true); true',
      );
      await b.waitFor('!game.story.cutscenes.active', 30);
    }
    await b.eval('game.story.quitMission(); true');
  },
);
