// Everglades water through clear spring water: the gator spot and two more (run with --suffix before + --q "&sbsmooth=0",
// and --suffix after); plus the South Beach wading shelf depth at 5 / 10 / 14 m out (must stay 0.66 / 1.07 / swim)
const HIDE = `(() => { if (!document.getElementById('wn-hide')) { const st = document.createElement('style'); st.id = 'wn-hide'; st.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.appendChild(st); } return 1; })()`;
const CAM = (eye, look) =>
  `(() => { const T = game.THREE, E = new T.Vector3(...${JSON.stringify(eye)}), L = new T.Vector3(...${JSON.stringify(look)}); game.cameraOverride = (dt, cam) => { cam.position.copy(E); cam.lookAt(L); if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); } return true; }; if (game.player?.mesh) game.player.mesh.visible = false; return 1; })()`;
const SPOTS = [
  ['gator', [-2280, -1008], [-2283, 2.4, -1012], [-2295, -0.2, -1022]],
  ['slough', [-2350, -1050], [-2350, 2.2, -1050], [-2400, -0.3, -1030]],
  ['heron', [-2450, -950], [-2450, 3, -950], [-2410, -0.3, -955]],
];
// wading shelf: walk out from the sand at South Beach along the shore normal and read the seabed under the player
const SHELF = `(() => { const C = game.city, x0 = 2470, z0 = 600; let sx = null; for (let x = x0 - 120; x < x0 + 900; x += 1) { if (C.isWater(x, z0)) { sx = x; break; } } if (sx == null) return 'no shore'; const out = {}; for (const d of [5, 10, 14, 20]) { const x = sx + d; out[d] = +((C.seaLevel ?? -0.12) - (game.city.seabed?.heightAt?.(x, z0) ?? NaN)).toFixed(2); } return { shoreX: sx, depth: out }; })()`;
export default [
  { name: 'hide', eval: HIDE },
  ...SPOTS.flatMap(([n, at, eye, look]) => [
    {
      name: 'tp ' + n,
      eval: `(() => { game.timeOfDay = 11; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(${at[0]}, undefined, ${at[1]}, 0); return 1; })()`,
      wait: 9,
    },
    {
      name: 'cam ' + n,
      eval: CAM(eye, look),
      wait: 5,
      shot: `glwater_${n}_{S}.png`,
    },
  ]),
  {
    name: 'tp beach',
    eval: `(() => { game.cameraOverride = null; game.teleport(2440, undefined, 600, 0); return 1; })()`,
    wait: 9,
  },
  { name: 'shelf', eval: SHELF },
];
