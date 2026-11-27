// Keys coast wildlife and the glades gators: close-ups, reactions (take-off, iguana run, gator lunge), cost.
const HIDE = `(() => { if (!document.getElementById('wn-hide')) { const st = document.createElement('style'); st.id = 'wn-hide'; st.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.appendChild(st); } return 1; })()`;
// camera at distance d from (x, z), looking at it from the side away from `away`
const CAM = (
  expr,
  d,
  h,
  side = 0.7,
) => `(() => { const T = game.THREE; const t = ${expr}; if (!t) return 'none'; window.__wt = t;
  const y = game.city.groundHeightAt(t.x, t.z); const a = (t.a ?? 0) + ${side};
  const eye = new T.Vector3(t.x + Math.sin(a) * ${d}, Math.max(y, -0.1) + ${h}, t.z + Math.cos(a) * ${d}), look = new T.Vector3(t.x, Math.max(y, -0.1) + 0.25, t.z);
  game.cameraOverride = (dt, cam) => { cam.position.copy(eye); cam.lookAt(look); if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); } return true; };
  if (game.player?.mesh) game.player.mesh.visible = false; return t; })()`;
const PICK = (
  kind,
  minD,
) => `(() => { const W = game.keysWildlife, p = game.player.position; const L = W.near(p.x, p.z, 260).filter((o) => o.t === '${kind}');
  L.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)); const o = L.find((o) => Math.hypot(o.x - p.x, o.z - p.z) > ${minD}) || L[0]; return o ? { x: o.x, z: o.z, n: L.length } : null; })()`;
const PICKN = (kind, minD, k) =>
  `(() => { const W = game.keysWildlife, p = game.player.position; const L = W.near(p.x, p.z, 60).filter((o) => o.t === '${kind}' && Math.hypot(o.x - p.x, o.z - p.z) > ${minD});
  L.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)); const o = L[${k}] || L[0]; return o ? { x: o.x, z: o.z, n: L.length } : null; })()`;
const PERF = `new Promise((res) => { const ts = []; let last = performance.now(); const t0 = last; (function f() { const n = performance.now(); ts.push(n - last); last = n; if (n - t0 < 3000) requestAnimationFrame(f); else { ts.shift(); ts.sort((x, y) => x - y); res({ avgMs: +(ts.reduce((x, y) => x + y, 0) / ts.length).toFixed(2), p95: +ts[Math.floor(ts.length * 0.95)].toFixed(1), max: +ts[ts.length - 1].toFixed(1), kw: game.keysWildlife?.stats, gl: game.everglades?.stats?.()?.wildlife }); } })(); })`;
export default [
  {
    name: 'tp keys',
    eval: `(() => { game.timeOfDay = 10; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(-1180, undefined, 5420, 0); return 1; })()`,
    wait: 4,
  },
  { name: 'hide', eval: HIDE },
  {
    name: 'stream',
    until: `(game.keysWildlife?.stats?.cells || 0) > 40`,
    max: 40,
    eval: `game.keysWildlife?.stats`,
  },
  { name: 'perf keys', eval: PERF },
  ...[0, 1, 2].map((k) => ({
    name: 'iguana ' + k,
    eval: CAM(PICKN('iguana', 8, k), 2.2, 0.8, 0.9 + k),
    wait: 2,
    shot: 'wild_iguana_' + 'abc'[k] + '.png',
  })),
  {
    // one placed in the open on the beach next to the player, so the model and its run are not hidden by plants
    name: 'iguana placed',
    eval: CAM(
      `(() => { const p = game.player.position, c = game.city; for (let r = 4; r < 40; r += 2) for (let a = 0; a < 6.28; a += 0.4) { const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (!c.isWater(x, z) && /sand|concrete|sidewalk|wood/.test(c.surfaceAt(x, z) || '')) { game.keysWildlife.spawnIguana(x, z, a); return { x, z, a: a + 2.2 }; } } return null; })()`,
      2.4,
      0.9,
      0,
    ),
    wait: 2,
    shot: 'wild_iguana_open.png',
  },
  {
    name: 'iguana placed far',
    eval: CAM('window.__wt', 7, 2.2, 0.6),
    wait: 1.5,
    shot: 'wild_iguana_open_mid.png',
  },
  {
    name: 'iguana run',
    eval: `(() => { const t = window.__wt; game.teleport(t.x + 4, undefined, t.z + 3, 0); return game.keysWildlife.near(t.x, t.z, 6).length; })()`,
    wait: 0.5,
    shot: 'wild_iguana_run.png',
  },
  {
    name: 'after',
    eval: `(() => { const t = window.__wt; return game.keysWildlife.near(t.x, t.z, 3).length; })()`,
  },
  {
    name: 'gull',
    eval: CAM(PICK('gull', 15), 5, 1.6),
    wait: 3,
    shot: 'wild_gulls.png',
  },
  {
    name: 'pelican',
    eval: CAM(PICK('pelican', 15), 6, 1.6),
    wait: 3,
    shot: 'wild_pelican.png',
  },
  {
    name: 'flush',
    eval: `(() => { const t = window.__wt; game.teleport(t.x + 3, undefined, t.z + 3, 0); return 1; })()`,
    wait: 1.2,
  },
  {
    name: 'fly cam',
    eval: `(() => { const T = game.THREE, t = window.__wt; const eye = new T.Vector3(t.x - 14, 4, t.z - 14), look = new T.Vector3(t.x, 4, t.z); game.cameraOverride = (dt, cam) => { cam.position.copy(eye); cam.lookAt(look); return true; }; return game.keysWildlife.stats; })()`,
    wait: 0.6,
    shot: 'wild_takeoff.png',
  },
  {
    name: 'tp glades',
    eval: `(() => { game.cameraOverride = null; game.teleport(-2300, undefined, -900, 0); return 1; })()`,
    wait: 6,
  },
  {
    name: 'glades stream',
    until: `(game.everglades?.stats?.()?.wildlife?.gators || 0) > 2`,
    max: 40,
    eval: `game.everglades?.stats?.()?.wildlife`,
  },
  { name: 'perf glades', eval: PERF },
  {
    name: 'gator',
    eval: CAM(
      `(() => { const W = game.everglades.parts.wildlife, p = game.player.position; let best = null; for (const c of W.cells.values()) for (const g of c.gators) { if (g.gone || g.inWater) continue; const d = Math.hypot(g.x - p.x, g.z - p.z); if (!best || d < best.d) best = { d, g }; } if (!best) return null; best.g.bold = true; window.__gator = best.g; return { x: best.g.x, z: best.g.z, a: best.g.h }; })()`,
      7,
      2.2,
      1.9,
    ),
    wait: 3,
    shot: 'wild_gator_bank.png',
  },
  {
    name: 'lunge',
    eval: `(() => { const g = window.__gator; game.teleport(g.x + Math.sin(g.h) * 3.6, undefined, g.z + Math.cos(g.h) * 3.6, g.h + Math.PI); if (game.player?.mesh) game.player.mesh.visible = true; return 1; })()`,
    wait: 0.5,
    shot: 'wild_gator_lunge.png',
  },
  {
    name: 'after lunge',
    eval: `(() => { const g = window.__gator; return { lunge: g.lunge, st: g.st, bit: g.bit, hp: game.player.health }; })()`,
    wait: 2,
    shot: 'wild_gator_retreat.png',
  },
];
