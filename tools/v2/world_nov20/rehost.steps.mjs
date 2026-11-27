// Re-hosted storefront interiors in the city: per district, the nearest re-hosted store (store type matches the model's
// sign, storefront snapped to the model's face), eye level, day and night; plus the re-host log
const HIDE = `(() => { if (!document.getElementById('wn-hide')) { const st = document.createElement('style'); st.id = 'wn-hide'; st.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.appendChild(st); } return 1; })()`;
const SHOW = (
  at,
) => `(() => { const R = game.interiorsRehost; const L = (R?.done || []).slice().sort((a, b) => Math.hypot(a.x - ${at[0]}, a.z - ${at[1]}) - Math.hypot(b.x - ${at[0]}, b.z - ${at[1]})); const d = L.find((q) => Math.hypot(q.x - ${at[0]}, q.z - ${at[1]}) < 700); if (!d) return { none: true, done: R?.done?.length, skipped: R?.skipped?.length };
  const sf = game.city.storefronts.find((s) => s.id === d.id); const T = game.THREE, fx = Math.sin(sf.facing), fz = Math.cos(sf.facing);
  game.teleport(sf.fx + fx * 4, undefined, sf.fz + fz * 4, sf.facing + Math.PI); const gy = game.city.groundHeightAt(sf.fx + fx * 10, sf.fz + fz * 10);
  const E = new T.Vector3(sf.fx + fx * 10 + fz * 3, gy + 1.7, sf.fz + fz * 10 - fx * 3), Lk = new T.Vector3(sf.fx, (sf.y ?? gy) + 2.2, sf.fz);
  game.cameraOverride = (dt, cam) => { cam.position.copy(E); cam.lookAt(Lk); if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); } return true; }; if (game.player?.mesh) game.player.mesh.visible = false;
  window.__rh = d; return d; })()`;
const BUILT = `(() => { const d = window.__rh; if (!d) return null; const s = (game.interiorsV2?.list || []).find((s) => s.sf?.id === d.id); return { id: d.id, model: d.model, type: s?.type, built: !!s?.built, w: d.w, faceFit: d.faceFit }; })()`;
const AREAS = [
  ['downtown', [407, -110]],
  ['brickell', [0, 1760]],
  ['havana', [-660, -55]],
];
export default [
  { name: 'hide', eval: HIDE },
  ...AREAS.flatMap(([n, at]) => [
    {
      name: 'tp ' + n,
      eval: `(() => { game.timeOfDay = 11; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(${at[0]}, undefined, ${at[1]}, 0); return 1; })()`,
      wait: 30,
    },
    { name: 'door ' + n, eval: SHOW(at), wait: 16 },
    { name: 'built ' + n, eval: BUILT, shot: `rehost2_${n}_day.png` },
    {
      name: 'night ' + n,
      eval: `(() => { game.timeOfDay = 21.5; return 1; })()`,
      wait: 4,
      shot: `rehost2_${n}_night.png`,
    },
    {
      name: 'day',
      eval: `(() => { game.timeOfDay = 11; game.cameraOverride = null; return 1; })()`,
    },
  ]),
  {
    name: 'log',
    eval: `({ done: game.interiorsRehost?.done?.length, swaps: game.interiorsRehost?.swaps, types: (game.interiorsRehost?.done || []).map((d) => d.model + ':' + d.type), skipped: game.interiorsRehost?.skipped, lib: globalThis.__libBuildings?.stats?.().skipped })`,
  },
];
