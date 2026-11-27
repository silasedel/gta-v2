// Grade pass (Nov 21): downtown street, Brickell from the causeway, a Keys street, the Everglades airboat dock at
// 09:00, 13:00, 18:30, 20:00, 23:00 in clear weather. Run plain and with --q "&grade=old" --suffix _old.
import nw from './nightwin.steps.mjs';
import br from './nightwin2.steps.mjs';
const HIDE = nw[0].eval;
const TIMES = [9, 13, 18.5, 20, 23];
const tp = (x, z) =>
  `(() => { game.timeOfDay = 13; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(${x}, undefined, ${z}, 0); return 1; })()`;
const cam = (x, z, h, back, up, look) =>
  `(() => { const T = game.THREE, fx = Math.sin(${h}), fz = Math.cos(${h}); const gy = game.player?.mesh?.position?.y ?? 0; const E = new T.Vector3(${x} + fx * ${back}, gy + ${up}, ${z} + fz * ${back}), L = new T.Vector3(${x} - fx * ${look}, gy + 6, ${z} - fz * ${look}); game.cameraOverride = (dt, c) => { c.position.copy(E); c.lookAt(L); if (c.fov !== 60) { c.fov = 60; c.updateProjectionMatrix(); } return true; }; if (game.player?.mesh) game.player.mesh.visible = false; return 1; })()`;
const times = (place) =>
  TIMES.map((t) => ({
    name: `${place} ${t}`,
    eval: `(() => { game.timeOfDay = ${t}; game.weather?.set?.('clear', { instant: true }); return 1; })()`,
    wait: 5,
    shot: `grade_${place}_${String(t).replace('.', '')}{S}.png`,
  }));
const dtFrame = nw.find((s) => s.name === 'frame downtown_night');
const brCam = br.find((s) => s.name === 'cam');
export default [
  { name: 'hide', eval: HIDE },
  { name: 'tp downtown', eval: tp(407, -110), wait: 13 },
  { name: 'cam downtown', eval: dtFrame.eval, wait: 2 },
  ...times('downtown'),
  { name: 'tp brickell', eval: tp(300, 1800), wait: 13 },
  { name: 'cam brickell', eval: brCam.eval, wait: 2 },
  ...times('brickell'),
  { name: 'tp keys', eval: tp(-1070, 5580), wait: 13 },
  { name: 'cam keys', eval: cam(-1070, 5580, 0.3, 2, 2, 60), wait: 2 },
  ...times('keys'),
  { name: 'tp dock', eval: tp(-1677, -858), wait: 13 },
  { name: 'cam dock', eval: cam(-1677, -858, Math.PI, 6, 3, 30), wait: 2 },
  ...times('dock'),
];
