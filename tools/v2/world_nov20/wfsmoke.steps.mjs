// Waterfront dusk re-shot (camera moved off the street lamp), then a car explosion 60 m out: burning panels (blast set 30 m up so the trails cross open sky)'
// smoke trails should read as continuous ribbons, not strings of separate dark balls
import n from './nightwin.steps.mjs';
const i = n.findIndex((s) => s.name === 'tp waterfront');
const BOOM = `(() => { const T = game.THREE, x = game.explosionFx; if (!x) return 'no xfx'; const c = new T.Color(0.6, 0.1, 0.1); x.explode(new T.Vector3(800, 30, -64), { scale: 1, floor: 0.2, chunks: 16, panels: [0, 1.6, 3.2, 4.7].map((d) => ({ dir: d, w: 1.4, l: 1.1, color: c })) }); return 1; })()`;
export default [
  ...n.slice(0, 1),
  ...n.slice(i, i + 2),
  { name: 'boom', eval: BOOM, wait: 1.3, shot: 'wfsmoke_1.png' },
  { name: 'later', wait: 1.2, shot: 'wfsmoke_2.png' },
];
