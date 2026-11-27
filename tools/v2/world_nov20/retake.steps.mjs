// retakes: Marathon at eye level from the road, a clear gator (in the water and on a bank, from above the ferns)
const HIDE = `(() => { if (!document.getElementById('wn-hide')) { const st = document.createElement('style'); st.id = 'wn-hide'; st.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.appendChild(st); } return 1; })()`;
const GATOR = (inWater, d, h, name) => ({
  name,
  eval: `(() => { const T = game.THREE, W = game.everglades.parts.wildlife, p = game.player.position; let best = null; for (const c of W.cells.values()) for (const g of c.gators) { if (g.gone || g.inWater !== ${inWater}) continue; const dd = Math.hypot(g.x - p.x, g.z - p.z); if (!best || dd < best.d) best = { d: dd, g }; } if (!best) return 'none'; const g = best.g; const a = g.h + 1.2; const e = new T.Vector3(g.x + Math.sin(a) * ${d}, g.y + ${h}, g.z + Math.cos(a) * ${d}), l = new T.Vector3(g.x, g.y + 0.2, g.z); game.cameraOverride = (dt, cam) => { cam.position.copy(e); cam.lookAt(l); if (cam.fov !== 45) { cam.fov = 45; cam.updateProjectionMatrix(); } return true; }; if (game.player?.mesh) game.player.mesh.visible = false; return { x: Math.round(g.x), z: Math.round(g.z), d: Math.round(best.d) }; })()`,
  wait: 3,
  shot: name + '.png',
});
export default [
  { name: 'hide', eval: HIDE },
  {
    name: 'tp',
    eval: `(() => { game.timeOfDay = 10.5; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(-2860, undefined, 6640, 0); return 1; })()`,
    wait: 4,
  },
  {
    name: 'town',
    until: `game.towns?.list?.find((t) => t.name === 'Marathon')?.state === 'built'`,
    max: 60,
    wait: 6,
  },
  {
    name: 'road eye',
    eval: `(() => { const T = game.THREE, t = game.towns.list.find((t) => t.name === 'Marathon'), f = t.plan.shops[0].f; const e = new T.Vector3(f.x - f.tx * 70, 1.7, f.z - f.tz * 70), l = new T.Vector3(f.x + f.tx * 40, 2.5, f.z + f.tz * 40); game.cameraOverride = (dt, cam) => { cam.position.copy(e); cam.lookAt(l); if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } return true; }; if (game.player?.mesh) game.player.mesh.visible = false; return 1; })()`,
    wait: 4,
    shot: 'marathon_road_eye.png',
  },
  {
    name: 'road eye back',
    eval: `(() => { const T = game.THREE, t = game.towns.list.find((t) => t.name === 'Marathon'), f = t.plan.shops[0].f; const e = new T.Vector3(f.x + f.tx * 90, 1.7, f.z + f.tz * 90), l = new T.Vector3(f.x - f.tx * 20, 2.5, f.z - f.tz * 20); game.cameraOverride = (dt, cam) => { cam.position.copy(e); cam.lookAt(l); return true; }; return 1; })()`,
    wait: 4,
    shot: 'marathon_road_eye2.png',
  },
  {
    name: 'tp glades',
    eval: `(() => { game.cameraOverride = null; game.teleport(-2300, undefined, -900, 0); return 1; })()`,
    wait: 6,
  },
  {
    name: 'stream',
    until: `(game.everglades?.stats?.()?.wildlife?.gators || 0) > 4`,
    max: 40,
    wait: 3,
  },
  GATOR(true, 6, 2.2, 'wild_gator_water'),
  GATOR(false, 5.5, 4.2, 'wild_gator_bank_clear'),
];
