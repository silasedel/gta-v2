// Rural night (Nov 21): civic fronts, a Keys street and the Gator Gus airboat dock at 22:00 under an overcast deck
// (the case that read as brown dusk), downtown for comparison, and the Everglades clinic by day (unchanged).
// Run plain and with --q "&urban=1" --suffix _old (forces the old city glow everywhere).
const HIDE = `(() => { if (!document.getElementById('wn-hide')) { const st = document.createElement('style'); st.id = 'wn-hide'; st.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.appendChild(st); } return 1; })()`;
// player respawn spot + heading (docs/v2/shots/police_nov20/report_respawn.json); the building is behind it
const SITES = {
  dt_station: [606, 99, 3.07],
  gl_clinic: [-3353, 3143, 1.08],
  gl_station: [-3394, 3024, 2.32],
  kl_hospital: [-1058, 5603, 2.59],
  kl_station: [-1087, 5550, 1.06],
};
const go = (name, x, z, h, tod, wx, back = 24, up = 3, look = 8) => [
  {
    name: 'tp ' + name,
    eval: `(() => { game.timeOfDay = ${tod}; game.weather?.set?.('${wx}', { instant: true }); game.weather?.hold?.(true); game.teleport(${x}, undefined, ${z}, 0); return 1; })()`,
    wait: 13,
  },
  {
    name: 'cam ' + name,
    eval: `(() => { const T = game.THREE, fx = Math.sin(${h}), fz = Math.cos(${h}); const gy = game.player?.mesh?.position?.y ?? 0; const E = new T.Vector3(${x} + fx * ${back}, gy + ${up}, ${z} + fz * ${back}), L = new T.Vector3(${x} - fx * ${look}, gy + 6, ${z} - fz * ${look}); game.timeOfDay = ${tod}; game.cameraOverride = (dt, cam) => { cam.position.copy(E); cam.lookAt(L); if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } return true; }; return JSON.stringify({ d: game.city?.districtAt?.(${x}, ${z}), urban: +(game.env?.urban ?? -1).toFixed(2), hemi: +(game.env?.hemi?.intensity ?? -1).toFixed(2), exp: +(game.renderer.toneMappingExposure).toFixed(2) }); })()`,
    wait: 6,
    shot: `rural_${name}{S}.png`,
  },
  {
    name: 'after ' + name,
    eval: `JSON.stringify({ urban: +(game.env?.urban ?? -1).toFixed(2), hemi: +(game.env?.hemi?.intensity ?? -1).toFixed(2), hc: game.env?.hemi?.color?.toArray().map((v) => +v.toFixed(3)) })`,
  },
];
export default [
  { name: 'hide', eval: HIDE },
  ...go('gl_clinic_2200', ...SITES.gl_clinic, 22, 'overcast'),
  ...go('gl_station_2200', ...SITES.gl_station, 22, 'overcast'),
  ...go('gl_dock_2200', -1677, -858, Math.PI, 22, 'overcast', 6, 3, 30),
  ...go('kl_station_2200', ...SITES.kl_station, 22, 'overcast'),
  ...go('kl_hospital_2200', ...SITES.kl_hospital, 22, 'overcast'),
  ...go('kl_street_2200', -1070, 5580, 0.3, 22, 'overcast', 2, 2, 60),
  ...go('dt_station_2200', ...SITES.dt_station, 22, 'overcast'),
  ...go('gl_clinic_1300', ...SITES.gl_clinic, 13, 'overcast'),
];
