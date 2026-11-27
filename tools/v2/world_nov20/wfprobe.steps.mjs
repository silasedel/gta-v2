// Waterfront dusk artifacts: raycast the screen pixels of the white diagonal pole and the dark puff trail, list what is hit
import n from './nightwin.steps.mjs';
const i = n.findIndex((s) => s.name === 'tp waterfront');
const PROBE = `(() => {
  const T = game.THREE, cam = game.camera, rc = new T.Raycaster(); rc.far = 3000;
  const W = innerWidth, H = innerHeight, sx = W / 1600, sy = H / 900;
  const pts = { pole1: [650, 150], pole2: [690, 330], cyl: [640, 230], puff1: [1068, 18], puff2: [1005, 92], puff3: [968, 160], puff4: [932, 240], puff5: [880, 312] };
  const chain = (o) => { const a = []; for (let p = o; p && a.length < 7; p = p.parent) a.push((p.name || p.type) + (p.userData?.kind ? ':' + p.userData.kind : '')); return a.join(' < '); };
  const out = {};
  for (const [k, [x, y]] of Object.entries(pts)) {
    rc.setFromCamera(new T.Vector2((x * sx) / W * 2 - 1, -((y * sy) / H) * 2 + 1), cam);
    const hits = rc.intersectObjects(game.scene.children, true).filter((h) => h.object.visible).slice(0, 3);
    out[k] = hits.map((h) => ({ d: +h.distance.toFixed(1), t: h.object.type, ch: chain(h.object), m: h.object.material?.type + '/' + (h.object.material?.name || ''), p: [h.point.x, h.point.y, h.point.z].map((v) => +v.toFixed(1)) }));
  }
  return JSON.stringify(out);
})()`;
export default [
  ...n.slice(0, 1),
  ...n
    .slice(i, i + 2)
    .map((s) => (s.shot ? { ...s, shot: 'wfprobe_before.png' } : s)),
  { name: 'probe', eval: PROBE },
];
