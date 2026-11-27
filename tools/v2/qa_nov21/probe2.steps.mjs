// QA Nov 21 probe 2: the black daytime sky seen in the sweep at Brickell, the Keys and the beach. Fresh session first
// (is it the place?), then the sweep's own order (a z-fight scan, a night visit, a far teleport back to day).
const NAN = `(() => { const s = game.scene.getObjectByName('sky'); const u = s?.material?.uniforms || {}; const bad = [];
  for (const [k, o] of Object.entries(u)) { const v = o.value; if (v == null) continue;
    const arr = typeof v === 'number' ? [v] : v.isColor ? [v.r, v.g, v.b] : v.isVector2 ? [v.x, v.y] : v.isVector3 ? [v.x, v.y, v.z] : v.isVector4 ? [v.x, v.y, v.z, v.w] : [];
    if (arr.some((x) => !Number.isFinite(x))) bad.push(k); }
  const m = s?.material; const c = game.camera;
  return JSON.stringify({ t: +game.timeOfDay.toFixed(2), skyVis: s?.visible, bad, depthFunc: m?.depthFunc, depthTest: m?.depthTest, depthWrite: m?.depthWrite, side: m?.side, near: c.near, far: c.far, scale: s?.scale?.x, layers: s?.layers?.mask, camLayers: c.layers.mask, bg: !!game.scene.background, ovr: game.scene.overrideMaterial ? 1 : 0, P: game.player.position.toArray().map((x) => Math.round(x)) }); })()`;
const GO = (x, z) =>
  `(async () => { const sp = __qa.sidewalkNear(${x}, ${z}); game.cameraOverride = null; return JSON.stringify(await __qa.goArea(sp.x, sp.z, sp.h || 0, 40)); })()`;
export default [
  {
    name: 'setup',
    eval: `(() => { game.timeExternal = true; game.timeOfDay = 11.5; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); return 1; })()`,
  },
  { name: 'brickell fresh', eval: GO(0, 1760), wait: 6 },
  { name: 'sky bk fresh', eval: NAN, shot: 'probe2_bk_fresh.jpg' },
  { name: 'beach fresh', eval: GO(2745, -660), wait: 6 },
  { name: 'sky beach fresh', eval: NAN, shot: 'probe2_beach_fresh.jpg' },
  { name: 'downtown', eval: GO(407, -110), wait: 5 },
  {
    name: 'zf view',
    eval: `(() => { const P = game.player.position.clone(); game.cameraOverride = (dt, cam) => { cam.position.set(P.x, P.y + 1.7, P.z); cam.lookAt(P.x + 30, P.y + 1, P.z); return true; }; return 1; })()`,
    wait: 2,
    zf: 'probe2_zf.png',
  },
  { name: 'sky after zf', eval: NAN },
  {
    name: 'free',
    eval: `(() => { game.cameraOverride = null; return 1; })()`,
    wait: 2,
    shot: 'probe2_dt_after_zf.jpg',
  },
  { name: 'brickell after zf', eval: GO(0, 1760), wait: 6 },
  { name: 'sky bk after zf', eval: NAN, shot: 'probe2_bk_after_zf.jpg' },
];
