// Marathon strip-town pass: eye-level shots from the road, a strip plaza lot, the power line, the ramp and pier;
// day and night.
const HIDE = `(() => { if (!document.getElementById('wn-hide')) { const st = document.createElement('style'); st.id = 'wn-hide'; st.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.appendChild(st); } return 1; })()`;
const TOWN = `game.towns.list.find((t) => t.name === 'Marathon')`;
const SETCAM = `const go = (e, l, fov = 60) => { const T = game.THREE; const E = new T.Vector3(...e), L = new T.Vector3(...l); game.cameraOverride = (dt, cam) => { cam.position.copy(E); cam.lookAt(L); if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); } return true; }; if (game.player?.mesh) game.player.mesh.visible = false; };`;
const VIEWS = {
  // straight down on the first lot (debug: what paints over the pad)
  lotTop: `(() => { ${SETCAM} const L = ${TOWN}.plan.lots[0]; go([L.x + 0.01, L.y + 45, L.z], [L.x, L.y, L.z], 50); return { padY: L.padY, y: L.y }; })()`,
  // along the road through the strip, from both ends, at driver eye height
  road1: `(() => { ${SETCAM} const t = ${TOWN}, f = t.plan.shops[0].f; go([f.x - f.tx * 45 + f.tz * 2, f.y ?? 1.6, f.z - f.tz * 45 - f.tx * 2].map((v, i) => (i === 1 ? game.city.groundHeightAt(f.x - f.tx * 45, f.z - f.tz * 45) + 1.6 : v)), [f.x + f.tx * 40, 2.5, f.z + f.tz * 40]); return 1; })()`,
  road2: `(() => { ${SETCAM} const t = ${TOWN}, f = t.plan.shops[0].f; const ex = f.x + f.tx * 100, ez = f.z + f.tz * 100; go([ex, game.city.groundHeightAt(ex, ez) + 1.6, ez], [f.x - f.tx * 60, 2.5, f.z - f.tz * 60]); return 1; })()`,
  // a strip plaza from its curb cut, looking over the lot at the storefronts
  lot: `(() => { ${SETCAM} const L = ${TOWN}.plan.lots[0]; if (!L) return 'no lot'; const ex = L.curb.x - L.nx * 3 + L.tx * 6, ez = L.curb.z - L.nz * 3 + L.tz * 6; go([ex, L.y + 1.7, ez], [L.x + L.nx * 8, L.y + 2.2, L.z + L.nz * 8]); return { lots: ${TOWN}.plan.lots.length }; })()`,
  lot2: `(() => { ${SETCAM} const L = ${TOWN}.plan.lots[1] || ${TOWN}.plan.lots[0]; const ex = L.curb.x - L.nx * 3 - L.tx * 10, ez = L.curb.z - L.nz * 3 - L.tz * 10; go([ex, L.y + 1.7, ez], [L.x + L.nx * 8, L.y + 2.5, L.z + L.nz * 8]); return 1; })()`,
  pier: `(() => { ${SETCAM} const t = ${TOWN}; const o = (t.libObjs || []).find((o) => /pier/.test(o.name)); if (!o) return 'no pier'; const p = o.position; go([p.x + 12, 2.2, p.z + 9], [p.x, 0.6, p.z]); return [Math.round(p.x), Math.round(p.z)]; })()`,
};
const shots = (tag) =>
  Object.entries(VIEWS).map(([k, v]) => ({
    name: k + ' ' + tag,
    eval: v,
    wait: 3,
    shot: `marathon2_${k}_${tag}.png`,
  }));
export default [
  { name: 'hide', eval: HIDE },
  {
    name: 'tp',
    eval: `(() => { game.timeOfDay = 10.5; game.weather?.set?.('clear', { instant: true }); game.weather?.hold?.(true); game.teleport(-2880, undefined, 6650, 0); return 1; })()`,
    wait: 4,
  },
  {
    name: 'town',
    until: `${TOWN}?.state === 'built'`,
    max: 60,
    eval: `(() => { const t = ${TOWN}; return { lots: t.plan.lots?.length, poles: t.plan.poles?.length, models: t.plan.models, shops: t.plan.shops.length, strip: t.plan.shops.filter((s) => s.strip !== undefined).length, libObjs: t.libObjs?.length, strip: !!t.stripMesh, trees: t.plan.trees.length, stations: game.ownership?.stations?.near(t.x, t.z, 500)?.map((q) => q.id) }; })()`,
    wait: 8,
  },
  ...shots('day'),
  {
    name: 'night',
    eval: `(() => { game.timeOfDay = 21.5; return 1; })()`,
    wait: 4,
  },
  ...shots('night').filter((s) => !/pier/.test(s.name)),
  { name: 'free', eval: `(() => { game.cameraOverride = null; return 1; })()` },
];
