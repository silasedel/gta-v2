// QA Nov 21 probe: (1) black sky after the clock jumps from night back to day; (2) the hospital respawn spots;
// (3) grass clumps the on-road audit found on the carriageway downtown.
const NAN = `(() => { const s = game.scene.getObjectByName('sky'); const u = s?.material?.uniforms || {}; const bad = [];
  for (const [k, o] of Object.entries(u)) { const v = o.value; if (v == null) continue;
    const arr = typeof v === 'number' ? [v] : v.isColor ? [v.r, v.g, v.b] : v.isVector2 ? [v.x, v.y] : v.isVector3 ? [v.x, v.y, v.z] : v.isVector4 ? [v.x, v.y, v.z, v.w] : [];
    if (arr.some((x) => !Number.isFinite(x))) bad.push(k + '=' + arr.map((x) => +(+x).toFixed(3)).join(',')); }
  const fog = game.scene.fog; return JSON.stringify({ t: game.timeOfDay, skyVis: s?.visible, bg: !!game.scene.background, bad,
    exp: game.renderer.toneMappingExposure, fog: fog ? [fog.color.r, fog.color.g, fog.color.b, fog.density].map((x) => +(+x).toFixed(4)) : null,
    under: game.env?.underwater, indoor: game.env?.indoor, envExp: game.env?.exposure,
    zen: u.uZenith?.value && [u.uZenith.value.r, u.uZenith.value.g, u.uZenith.value.b].map((x) => +x.toFixed(3)),
    skyExp: u.uSkyExposure?.value, night: u.uNight?.value, sun: u.sunDir?.value && u.sunDir.value.toArray().map((x) => +x.toFixed(3)) }); })()`;
const EYE = (x, z, h, y = 1.7, d = 30) =>
  `(() => { const gy = game.city.groundHeightAt(${x}, ${z}) ?? 0; game.cameraOverride = (dt, cam) => { cam.position.set(${x}, gy + ${y}, ${z}); cam.lookAt(${x} + Math.sin(${h}) * ${d}, gy + 1, ${z} + Math.cos(${h}) * ${d}); return true; }; return gy; })()`;
const TOP = (x, z, hgt = 45) =>
  `(() => { const gy = game.city.groundHeightAt(${x}, ${z}) ?? 0; game.cameraOverride = (dt, cam) => { cam.position.set(${x} + 0.01, gy + ${hgt}, ${z} + 12); cam.lookAt(${x}, gy, ${z}); return true; }; return JSON.stringify({ gy, water: game.city.isWater?.(${x}, ${z}), zone: game.city.zoneAt?.(${x}, ${z}), surf: game.city.surfaceAt?.(${x}, ${z}) }); })()`;
const GO = (x, z, h = 0) =>
  `(async () => JSON.stringify(await __qa.goArea(${x}, ${z}, ${h}, 40)))()`;
export default [
  {
    name: 'weather',
    eval: `(() => { game.timeExternal = true; game.timeOfDay = 11.5; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); return 1; })()`,
  },
  { name: 'go dt', eval: GO(433, -159), wait: 6 },
  { name: 'eye', eval: EYE(433, -159, 0.0), wait: 3 },
  { name: 'sky fresh', eval: NAN, shot: 'probe_sky_a_fresh.jpg' },
  {
    name: 'night',
    eval: `(() => { game.timeOfDay = 22; return 1; })()`,
    wait: 6,
  },
  { name: 'sky night', eval: NAN, shot: 'probe_sky_b_night.jpg' },
  {
    name: 'back to day',
    eval: `(() => { game.timeOfDay = 11.5; return 1; })()`,
    wait: 3,
  },
  { name: 'sky day 3s', eval: NAN, wait: 9 },
  { name: 'sky day 12s', eval: NAN, shot: 'probe_sky_c_backday.jpg' },
  // natural clock wrap at midnight then daylight (what a player sees after a long night)
  {
    name: 'wrap',
    eval: `(() => { game.timeOfDay = 23.95; return 1; })()`,
    wait: 4,
  },
  { name: 'sky after wrap', eval: NAN },
  {
    name: 'morning',
    eval: `(() => { game.timeOfDay = 9; return 1; })()`,
    wait: 8,
  },
  { name: 'sky morning', eval: NAN, shot: 'probe_sky_d_morning.jpg' },
  { name: 'free', eval: `(() => { game.cameraOverride = null; return 1; })()` },
  // hospital respawn spots seen in the sweep (downtown and Brickell)
  { name: 'go hosp dt', eval: GO(731.9, -358.1), wait: 8 },
  {
    name: 'hosp dt player',
    eval: `(() => { game.cameraOverride = null; return JSON.stringify({ P: game.player.position.toArray().map((x) => +x.toFixed(2)), feet: game.player.position.y - (__qa.physY(game.player.position.x, game.player.position.z, game.player.position.y + 2, true) ?? NaN) }); })()`,
    wait: 2,
    shot: 'probe_hosp_dt_player.jpg',
  },
  {
    name: 'hosp dt top',
    eval: TOP(731.9, -358.1, 50),
    wait: 3,
    shot: 'probe_hosp_dt_top.jpg',
  },
  {
    name: 'hosp dt layers',
    eval: `(async () => { const M = await import('/src/world/ground/layerAudit.js'); const L = M.layerScan(game, { x: 731.9, z: -358.1, r: 25, step: 2 }); return JSON.stringify({ mats: L.mats, pairs: L.pairs }); })()`,
  },
  { name: 'go hosp bk', eval: GO(168.3, 1895.5), wait: 8 },
  {
    name: 'hosp bk player',
    eval: `(() => { game.cameraOverride = null; return 1; })()`,
    wait: 2,
    shot: 'probe_hosp_bk_player.jpg',
  },
  {
    name: 'hosp bk top',
    eval: TOP(168.3, 1895.5, 50),
    wait: 3,
    shot: 'probe_hosp_bk_top.jpg',
  },
  // grass on the carriageway (layerAudit onRoad) downtown
  { name: 'go grass', eval: GO(433, -165), wait: 5 },
  {
    name: 'grass look',
    eval: `(() => { game.cameraOverride = (dt, cam) => { cam.position.set(433.5, 3.2, -165.5); cam.lookAt(430.8, 0.2, -170.1); return true; }; return 1; })()`,
    wait: 3,
    shot: 'probe_grass_road.jpg',
  },
  {
    name: 'grass data',
    eval: `(async () => { const M = await import('/src/world/ground/layerAudit.js'); const R = M.onRoad(game, { x: 433, z: -165, r: 25 }); const G = game.city.roadGraph; const e = G.nearestEdge(430.8, -170.1, {}, 30); return JSON.stringify({ onRoad: R, edge: e && { dist: e.dist, w: e.edge.width, kind: e.edge.kind }, surf: game.city.surfaceAt?.(430.8, -170.1), gm: game.groundGrass?.stats }); })()`,
  },
  {
    name: 'free2',
    eval: `(() => { game.cameraOverride = null; return 1; })()`,
  },
];
