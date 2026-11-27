// Library buildings A/B (run with --q "&libcull=1" --suffix before, and --suffix after): eye-level views framed on the
// nearest library building of each area (same building in both runs), frame time and library draw stats
const HIDE = `(() => { if (!document.getElementById('wn-hide')) { const st = document.createElement('style'); st.id = 'wn-hide'; st.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.appendChild(st); } return 1; })()`;
const PERF = `new Promise((res) => { const ts = []; let last = performance.now(); const t0 = last; (function f() { const n = performance.now(); ts.push(n - last); last = n; if (n - t0 < 5000) requestAnimationFrame(f); else { ts.shift(); ts.sort((x, y) => x - y); const r = game.renderer.info.render; const L = globalThis.__libBuildings?.stats?.(); res({ avgMs: +(ts.reduce((x, y) => x + y, 0) / ts.length).toFixed(2), p50: +ts[Math.floor(ts.length * 0.5)].toFixed(1), p95: +ts[Math.floor(ts.length * 0.95)].toFixed(1), calls: r.calls, tris: r.triangles, libEntries: L?.entries, libDraws: L?.draws, culled: L?.culled }); } })(); })`;
// frame the nearest library building (not roof clutter) from 1.7 m at a distance fitting its size
const FRAME = (at) =>
  `(() => { const T = game.THREE, L = globalThis.__libBuildings; let best = null; for (const e of L.entries.values()) { if (!e.L || e._res || e.cls === 'clutter' || /roof|vents|tank|shutter|fire_escape/.test(e.name)) continue; const d = Math.hypot(e.x - ${at[0]}, e.z - ${at[1]}); if (!best || d < best.d) best = { d, e }; } if (!best) return null; const e = best.e, m = L.LIB[e.name], k = (e.s || 1) / m.k; const fx = e.L.front[0], fz = e.L.front[1]; const back = (m.d * k) / 2 + Math.max(22, m.h * k * 0.6); const ex = e.x + fx * back + fz * 6, ez = e.z + fz * back - fx * 6; const E = new T.Vector3(ex, game.city.groundHeightAt(ex, ez) + 1.7, ez), Lk = new T.Vector3(e.x, e.y + Math.min(m.h * k, 40) * 0.45, e.z); game.cameraOverride = (dt, cam) => { cam.position.copy(E); cam.lookAt(Lk); if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } return true; }; if (game.player?.mesh) game.player.mesh.visible = false; return { name: e.name, x: Math.round(e.x), z: Math.round(e.z) }; })()`;
const SPOTS = [
  ['downtown', [407, -110]],
  ['brickell', [0, 1760]],
  ['havana', [-660, -55]],
];
export default [
  { name: 'hide', eval: HIDE },
  ...SPOTS.flatMap(([n, at]) => [
    {
      name: 'tp ' + n,
      eval: `(() => { game.timeOfDay = 11; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(${at[0]}, undefined, ${at[1]}, 0); return 1; })()`,
      wait: 12,
    },
    { name: 'frame ' + n, eval: FRAME(at), wait: 25 },
    { name: 'perf ' + n, eval: PERF },
    { name: 'shot ' + n, shot: `lib_${n}_{S}.png` },
  ]),
  {
    name: 'gas stations',
    eval: `(() => { const out = []; for (const [id, e] of globalThis.__libBuildings.entries) if (e.name === 'gas_station') out.push(id + ' ' + Math.round(e.x) + ',' + Math.round(e.z)); return { n: out.length, first: out.slice(0, 5), stations: game.ownership?.stations?.all?.().length }; })()`,
  },
];
