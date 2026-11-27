// Brickell towers at night from Brickell Key / the bay side (the street framing ran into a canopy)
const HIDE = `(() => { if (!document.getElementById('wn-hide')) { const st = document.createElement('style'); st.id = 'wn-hide'; st.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.appendChild(st); } return 1; })()`;
export default [
  { name: 'hide', eval: HIDE },
  {
    name: 'tp',
    eval: `(() => { game.timeOfDay = 22.5; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(300, undefined, 1800, 0); return 1; })()`,
    wait: 14,
  },
  {
    name: 'cam',
    eval: `(() => { const T = game.THREE, E = new T.Vector3(330, 8, 1820), L = new T.Vector3(0, 45, 1750); game.timeOfDay = 22.5; game.cameraOverride = (dt, cam) => { cam.position.copy(E); cam.lookAt(L); if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } return true; }; if (game.player?.mesh) game.player.mesh.visible = false; return 1; })()`,
    wait: 10,
    shot: 'nightwin_brickell_night.png',
  },
];
