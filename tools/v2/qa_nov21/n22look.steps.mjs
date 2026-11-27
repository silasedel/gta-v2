// QA Nov 22: fixed-camera look at listed spots. Spots come from the JSON file in N22_SPOTS:
//   [{ "name": "brk_bar", "at": [x, z], "eye": [x, yAboveGround, z], "look": [x, yAboveGround, z], "fov": 55, "pick": true,
//      "until": "<page expression>" }]
// "pick" names the meshes under the screen center (and the eye-to-look ray) in the log.
//   SL_PORT=52xx N22_SPOTS=spots.json node tools/v2/qa_nov21/run.mjs n22look
import fs from 'node:fs';

const spots = JSON.parse(fs.readFileSync(process.env.N22_SPOTS, 'utf8'));
const steps = [
  {
    name: 'setup',
    eval: `(() => { game.timeExternal = true; game.timeOfDay = 11.5; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); if (game.police) game.police.enabled = false; window.__gy = (x, z) => { const v = game.groundHeightAt ? game.groundHeightAt(x, z) : 0; return Number.isFinite(v) ? v : 0; }; return 1; })()`,
  },
];
for (const s of spots) {
  const at = s.at || [s.look[0], s.look[2]];
  steps.push({
    name: s.name + ' go',
    eval: `(async () => JSON.stringify(await __qa.goArea(${at[0]}, ${at[1]}, 0, ${s.wait || 20})))()`,
    wait: 1,
  });
  // "until": a page expression to wait for (up to 90 s) before the shot, e.g. the air station being fully built
  // "eval": page code run before the shot (A/B toggles); its result is logged
  if (s.eval) steps.push({ name: s.name + ' eval', eval: s.eval, wait: 1 });
  if (s.until) steps.push({ name: s.name + ' until', until: s.until, max: 90 });
  const cam = `const ey = __gy(${s.eye[0]}, ${s.eye[2]}) + ${s.eye[1]}; const ly = __gy(${s.look[0]}, ${s.look[2]}) + ${s.look[1]};`;
  steps.push({
    name: s.name + ' cam',
    eval: `(() => { ${cam} game.cameraOverride = (dt, c) => { c.position.set(${s.eye[0]}, ey, ${s.eye[2]}); c.up.set(0, 1, 0); c.lookAt(${s.look[0]}, ly, ${s.look[2]}); if (c.fov !== ${s.fov || 55}) { c.fov = ${s.fov || 55}; c.updateProjectionMatrix(); } return true; }; return 1; })()`,
    wait: s.settle || 3,
    shot: `n22l_${s.name}.jpg`,
  });
  if (s.pick)
    steps.push({
      name: s.name + ' pick',
      eval: `(async () => { ${cam} const T = await import('/node_modules/three/build/three.module.js'); const o = new T.Vector3(${s.eye[0]}, ey, ${s.eye[2]}); const d = new T.Vector3(${s.look[0]}, ly, ${s.look[2]}).sub(o).normalize(); const rc = new T.Raycaster(o, d, 0, 400); rc.camera = game.camera; const hits = rc.intersectObjects(game.scene.children, true).filter((h) => h.object.visible).slice(0, 6); return JSON.stringify(hits.map((h) => { let n = h.object; const path = []; while (n && path.length < 4) { path.push(n.name || n.type); n = n.parent; } return { d: +h.distance.toFixed(2), p: [h.point.x, h.point.y, h.point.z].map((v) => +v.toFixed(2)), path: path.join('<'), mat: h.object.material?.name || '' }; })); })()`,
    });
  steps.push({ name: s.name + ' off', eval: 'game.cameraOverride = null; 1' });
}
export default steps;
