// Library night windows: night views framed on library buildings from their street side (downtown towers, Brickell
// towers, an Edgewater mid-rise), the bay waterfront skyline at dusk, and the downtown framing by day (no regression)
import brickell from './nightwin2.steps.mjs';

const HIDE = `(() => { if (!document.getElementById('wn-hide')) { const st = document.createElement('style'); st.id = 'wn-hide'; st.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.appendChild(st); } return 1; })()`;
const TP = (at, tod) =>
  `(() => { game.timeOfDay = ${tod}; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(${at[0]}, undefined, ${at[1]}, 0); return 1; })()`;
// nearest library building of the given classes to `at`, seen from its street side `back` m out at eye height
const FRAME = (at, cls, back, tod) =>
  `(() => { const T = game.THREE, L = globalThis.__libBuildings; let best = null; for (const e of L.entries.values()) { if (!e.L || e._res || !/${cls}/.test(e.cls)) continue; const d = Math.hypot(e.x - ${at[0]}, e.z - ${at[1]}); if (!best || d < best.d) best = { d, e }; } if (!best) return null; const e = best.e, m = L.LIB[e.name], k = (e.s || 1) / m.k, h = m.h * k; const fx = e.L.front[0], fz = e.L.front[1]; const bk = (m.d * k) / 2 + ${back}; const ex = e.x + fx * bk + fz * 12, ez = e.z + fz * bk - fx * 12; const E = new T.Vector3(ex, game.city.groundHeightAt(ex, ez) + 1.7, ez), Lk = new T.Vector3(e.x, e.y + Math.min(h, 90) * 0.5, e.z); game.timeOfDay = ${tod}; game.cameraOverride = (dt, cam) => { cam.position.copy(E); cam.lookAt(Lk); if (cam.fov !== 65) { cam.fov = 65; cam.updateProjectionMatrix(); } return true; }; if (game.player?.mesh) game.player.mesh.visible = false; return { name: e.name, cls: e.cls, x: Math.round(e.x), z: Math.round(e.z) }; })()`;
const V = (name, at, cls, back, tod) => [
  { name: 'tp ' + name, eval: TP(at, tod), wait: 14 },
  {
    name: 'frame ' + name,
    eval: FRAME(at, cls, back, tod),
    wait: 9,
    shot: `nightwin_${name}.png`,
  },
];
export default [
  { name: 'hide', eval: HIDE },
  ...V('downtown_night', [407, -110], '^tower$', 70, 21.5),
  ...brickell.filter((x) => x.name !== 'hide'),
  ...V('midrise_night', [308, -1452], '^mid$', 30, 20.5),
  { name: 'tp waterfront', eval: TP([900, -52], 19.7), wait: 14 },
  {
    name: 'cam waterfront',
    eval: `(() => { const T = game.THREE, E = new T.Vector3(900, 4, -52), L = new T.Vector3(420, 50, -112); game.timeOfDay = 19.7; game.cameraOverride = (dt, cam) => { cam.position.copy(E); cam.lookAt(L); if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } return true; }; if (game.player?.mesh) game.player.mesh.visible = false; return 1; })()`,
    wait: 9,
    shot: 'nightwin_waterfront_dusk.png',
  },
  ...V('downtown_day', [407, -110], '^tower$', 70, 11),
];
