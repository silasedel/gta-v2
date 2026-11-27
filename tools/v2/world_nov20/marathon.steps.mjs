// Marathon: the town plan (state, main street, shops, gas station) and shots from above and from the street.
const HIDE = `(() => { if (!document.getElementById('wn-hide')) { const st = document.createElement('style'); st.id = 'wn-hide'; st.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.appendChild(st); } return 1; })()`;
const CAM = (
  eye,
  look,
  fov = 55,
) => `(() => { const T = game.THREE, e = new T.Vector3(...${JSON.stringify(eye)}), l = new T.Vector3(...${JSON.stringify(look)});
  game.cameraOverride = (dt, cam) => { cam.position.copy(e); cam.lookAt(l); if (cam.fov !== ${fov}) { cam.fov = ${fov}; cam.updateProjectionMatrix(); } return true; };
  if (game.player?.mesh) game.player.mesh.visible = false; return 1; })()`;
export default [
  { name: 'hide', eval: HIDE },
  {
    name: 'tp',
    eval: `(() => { game.timeOfDay = 11; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(-2860, undefined, 6640, 0); return 1; })()`,
    wait: 4,
  },
  {
    name: 'town',
    until: `(() => { const t = game.towns?.list?.find((t) => t.name === 'Marathon'); return t && t.state !== 'idle' && t.state !== 'building'; })()`,
    max: 60,
    eval: `(() => { const t = game.towns?.list?.find((t) => t.name === 'Marathon'); const s = game.towns.stats().Marathon; return { state: t?.state, main: t?.plan?.main, gas: t?.plan?.gas && { x: Math.round(t.plan.gas.x), z: Math.round(t.plan.gas.z) }, counts: t?.plan?.counts, kinds: s?.kinds, buildMs: s?.buildMs, stations: game.ownership?.stations?.near(-2783, 6600, 400)?.map((q) => q.name + ' ' + Math.round(q.x) + ',' + Math.round(q.z) + ' spots ' + q.spots.length), gasObj: !!t?.gasObj, houses: game.houses?.stats?.() }; })()`,
  },
  { name: 'settle', wait: 8 },
  {
    name: 'aerial',
    eval: CAM([-2700, 140, 6420], [-2850, 0, 6630], 50),
    wait: 5,
    shot: 'marathon_aerial.png',
  },
  {
    name: 'street',
    eval: `(() => { const t = game.towns.list.find((t) => t.name === 'Marathon'); const f = t.plan.shops[0]; window.__mf = f; return f && { x: f.x, z: f.z, kind: f.kind }; })()`,
  },
  {
    name: 'street cam',
    eval: `(() => { const T = game.THREE, t = game.towns.list.find((t) => t.name === 'Marathon'), f = t.plan.shops[0]; const nx = Math.sin(f.ry), nz = Math.cos(f.ry); const e = new T.Vector3(f.x + nx * 26 + nz * 14, 2.2, f.z + nz * 26 - nx * 14), l = new T.Vector3(f.x, 3, f.z); game.cameraOverride = (dt, cam) => { cam.position.copy(e); cam.lookAt(l); if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } return true; }; return 1; })()`,
    wait: 4,
    shot: 'marathon_street.png',
  },
  {
    name: 'gas cam',
    eval: `(() => { const T = game.THREE, t = game.towns.list.find((t) => t.name === 'Marathon'), g = t.plan.gas; if (!g) return 'no gas'; const nx = Math.sin(g.ry), nz = Math.cos(g.ry); const e = new T.Vector3(g.x + nx * 48 + nz * 22, 5, g.z + nz * 48 - nx * 22), l = new T.Vector3(g.x, 3, g.z); game.cameraOverride = (dt, cam) => { cam.position.copy(e); cam.lookAt(l); return true; }; return 1; })()`,
    wait: 4,
    shot: 'marathon_gas.png',
  },
  {
    name: 'gas pumps',
    eval: `game.ownership?.stations?.near(-2783, 6600, 500)?.map((q) => ({ id: q.id, spots: q.spots.length }))`,
  },
  {
    name: 'free cam',
    eval: `(() => { game.cameraOverride = null; return 1; })()`,
  },
];
