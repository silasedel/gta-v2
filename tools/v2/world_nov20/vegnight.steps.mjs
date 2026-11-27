// Foliage at night (Nov 21): trees / palms / grass / bushes at 23:00 at the Everglades dock, Everglades City, a Keys
// street and downtown, plus the dock at 13:00 (unchanged). Run plain and with --q "&vegnight=0" --suffix _old.
import g from './grade.steps.mjs';
const pick = (place) => {
  const i = g.findIndex((s) => s.name === 'tp ' + place);
  return [g[i], g[i + 1]];
};
const at = (place, t) => ({
  name: `${place} ${t}`,
  eval: `(() => { game.timeOfDay = ${t}; game.weather?.set?.('clear', { instant: true }); return 1; })()`,
  wait: 6,
  shot: `vegnight_${place}_${t}{S}.png`,
});
const tp = (x, z) =>
  `(() => { game.timeOfDay = 23; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(${x}, undefined, ${z}, 0); return 1; })()`;
const cam = (x, z, h, back, up, look) =>
  `(() => { const T = game.THREE, fx = Math.sin(${h}), fz = Math.cos(${h}); const gy = game.player?.mesh?.position?.y ?? 0; const E = new T.Vector3(${x} + fx * ${back}, gy + ${up}, ${z} + fz * ${back}), L = new T.Vector3(${x} - fx * ${look}, gy + 4, ${z} - fz * ${look}); game.cameraOverride = (dt, c) => { c.position.copy(E); c.lookAt(L); if (c.fov !== 60) { c.fov = 60; c.updateProjectionMatrix(); } return true; }; if (game.player?.mesh) game.player.mesh.visible = false; return 1; })()`;
export default [
  g[0],
  ...pick('dock'),
  at('dock', 23),
  at('dock', 13),
  { name: 'tp evcity', eval: tp(-3353, 3143), wait: 13 },
  {
    name: 'cam evcity',
    eval: cam(-3353, 3143, 1.08 + Math.PI / 2, 2, 2, 50),
    wait: 2,
  },
  at('evcity', 23),
  ...pick('keys'),
  at('keys', 23),
  ...pick('downtown'),
  at('downtown', 23),
];
